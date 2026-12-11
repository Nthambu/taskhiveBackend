import { createHmac } from 'node:crypto';
import type { User } from '../users/user.entity.js';
import { ActivationPaymentStatus } from './activation-payment.entity.js';
import { PayoutsService } from './payouts.service.js';

process.env.PAYSTACK_SECRET_KEY = 'sk_test_secret';

function setup(paystackStatus: string, amount = 100) {
  const record = {
    id: 'p1',
    userId: 'u1',
    reference: 'T123',
    status: ActivationPaymentStatus.Pending,
    amountKes: 1,
  };
  const activationRepo = {
    find: vi.fn().mockResolvedValue([record]),
    findOne: vi.fn().mockResolvedValue(record),
    update: vi.fn(),
  };
  const paymentUpdate = vi.fn();
  const userUpdate = vi.fn();
  const ds = {
    transaction: vi.fn(async (fn: (m: unknown) => Promise<void>) =>
      fn({
        getRepository: (e: { name: string }) => ({
          update: e.name === 'User' ? userUpdate : paymentUpdate,
        }),
      }),
    ),
    getRepository: () => ({ update: userUpdate }),
  };
  const service = new PayoutsService(
    {} as never,
    activationRepo as never,
    ds as never,
    {} as never,
  );
  const get = vi.fn().mockResolvedValue({
    data: { data: { status: paystackStatus, reference: 'T123', amount } },
  });
  (service as unknown as { http: { get: typeof get } }).http = { get };
  return { service, activationRepo, paymentUpdate, userUpdate, get };
}

const user = () => ({ id: 'u1', activated: false }) as User;

describe('PayoutsService activation sync', () => {
  beforeEach(() => vi.clearAllMocks());

  it('activates the user when a pending payment succeeded on Paystack', async () => {
    const { service, paymentUpdate, userUpdate } = setup('success');
    const u = await service.syncActivation(user());
    expect(u.activated).toBe(true);
    expect(paymentUpdate).toHaveBeenCalledWith(
      { id: 'p1' },
      { status: ActivationPaymentStatus.Success },
    );
    expect(userUpdate).toHaveBeenCalledWith({ id: 'u1' }, { activated: true });
  });

  it('leaves an abandoned payment pending and the user inactive', async () => {
    const { service, activationRepo, userUpdate } = setup('abandoned');
    const u = await service.syncActivation(user());
    expect(u.activated).toBe(false);
    expect(activationRepo.update).not.toHaveBeenCalled();
    expect(userUpdate).not.toHaveBeenCalled();
  });

  it('does not activate on an underpaid transaction', async () => {
    const { service, userUpdate } = setup('success', 50);
    const u = await service.syncActivation(user());
    expect(u.activated).toBe(false);
    expect(userUpdate).not.toHaveBeenCalled();
  });

  it('swallows Paystack errors so /auth/me keeps working', async () => {
    const { service, get } = setup('success');
    get.mockRejectedValue(new Error('down'));
    await expect(service.syncActivation(user())).resolves.toMatchObject({
      activated: false,
    });
  });

  it('accepts a correctly signed webhook and rejects a bad signature', async () => {
    const { service, userUpdate } = setup('success');
    const body = Buffer.from(
      JSON.stringify({ event: 'charge.success', data: { reference: 'T123' } }),
    );
    const sig = createHmac('sha512', 'sk_test_secret').update(body).digest('hex');
    await expect(service.handlePaystackWebhook(body, 'bad')).rejects.toThrow();
    await service.handlePaystackWebhook(body, sig);
    expect(userUpdate).toHaveBeenCalledWith({ id: 'u1' }, { activated: true });
  });
});
