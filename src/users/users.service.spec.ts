import bcrypt from 'bcryptjs';
import { UserStatus } from '../common/enums.js';
import type { User } from './user.entity.js';
import { UsersService } from './users.service.js';

function setup(user: Partial<User> | null) {
  const repo = {
    findOne: vi.fn().mockResolvedValue(user),
    save: vi.fn(),
    update: vi.fn(),
    increment: vi.fn(),
  };
  const mail = { sendOtpEmail: vi.fn() };
  const service = new UsersService(repo as never, mail as never);
  return { service, repo, mail };
}

describe('UsersService password reset', () => {
  it('sends a hashed 6-digit OTP to a registered user', async () => {
    const user = { id: 'u1', email: 'a@b.com', status: UserStatus.Active } as User;
    const { service, repo, mail } = setup(user);
    await service.verifyEmailAndSendOtp('A@b.com');
    const otp = mail.sendOtpEmail.mock.calls[0][1] as string;
    expect(otp).toMatch(/^\d{6}$/);
    expect(await bcrypt.compare(otp, user.otpHash!)).toBe(true);
    expect(user.otpExpiresAt!.getTime()).toBeGreaterThan(Date.now());
    expect(repo.save).toHaveBeenCalled();
  });

  it('answers the same for an unknown email and sends nothing', async () => {
    const { service, mail } = setup(null);
    await expect(service.verifyEmailAndSendOtp('x@y.com')).resolves.toEqual({
      message: expect.any(String),
    });
    expect(mail.sendOtpEmail).not.toHaveBeenCalled();
  });

  const withOtp = async (over: Partial<User> = {}) =>
    ({
      id: 'u1',
      otpHash: await bcrypt.hash('123456', 4),
      otpExpiresAt: new Date(Date.now() + 60_000),
      otpAttempts: 0,
      ...over,
    }) as User;

  it('updates the password and clears the OTP for a correct code', async () => {
    const { service, repo } = setup(await withOtp());
    await service.updatePassword('a@b.com', 'newpassword1', '123456');
    const [, changes] = repo.update.mock.calls[0];
    expect(await bcrypt.compare('newpassword1', changes.passwordHash)).toBe(true);
    expect(changes).toMatchObject({ otpHash: null, otpExpiresAt: null, otpAttempts: 0 });
  });

  it('rejects a wrong code and counts the attempt', async () => {
    const { service, repo } = setup(await withOtp());
    await expect(service.updatePassword('a@b.com', 'newpassword1', '000000')).rejects.toThrow(
      'Invalid or expired code',
    );
    expect(repo.increment).toHaveBeenCalledWith({ id: 'u1' }, 'otpAttempts', 1);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('rejects an expired code or one with too many attempts', async () => {
    for (const over of [
      { otpExpiresAt: new Date(Date.now() - 1) },
      { otpAttempts: 5 },
    ]) {
      const { service, repo } = setup(await withOtp(over));
      await expect(service.updatePassword('a@b.com', 'newpassword1', '123456')).rejects.toThrow();
      expect(repo.update).toHaveBeenCalledWith(
        { id: 'u1' },
        { otpHash: null, otpExpiresAt: null, otpAttempts: 0 },
      );
    }
  });
});
