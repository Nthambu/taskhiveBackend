import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import * as crypto from 'node:crypto';
import { Repository } from 'typeorm';
import { UserStatus } from '../common/enums.js';
import { MailService } from '../mail/mail/mail.service.js';
import { User } from './user.entity.js';

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly repo: Repository<User>,
    private readonly mailService: MailService,
  ) {}

  findById(id: string) {
    return this.repo.findOne({ where: { id } });
  }

  findByEmail(email: string) {
    return this.repo.findOne({ where: { email: email.toLowerCase() } });
  }

  create(data: Partial<User>) {
    return this.repo.save(this.repo.create(data));
  }

  save(user: User) {
    return this.repo.save(user);
  }
  /**
   * Step 1 of a password reset: emails a 6-digit code valid for 5 minutes.
   * Answers the same way whether or not the email is registered, so the
   * endpoint can't be used to find out who has an account.
   */
  async verifyEmailAndSendOtp(email: string): Promise<{ message: string }> {
    const response = {
      message: 'If that email is registered, a reset code has been sent to it.',
    };
    const user = await this.findByEmail(email);
    if (!user || user.status !== UserStatus.Active) {
      return response;
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    user.otpHash = await bcrypt.hash(otp, 10);
    user.otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
    user.otpAttempts = 0;
    await this.repo.save(user);

    await this.mailService.sendOtpEmail(user.email, otp);
    return response;
  }

  /**
   * Step 2 of a password reset: checks the code and sets the new password.
   * A code works once, expires after 5 minutes, and is burned after 5 wrong
   * tries.
   */
  async updatePassword(
    email: string,
    password: string,
    otp: string,
  ): Promise<{ message: string }> {
    const invalid = new BadRequestException('Invalid or expired code');
    const user = await this.findByEmail(email);
    if (!user || !user.otpHash || !user.otpExpiresAt) {
      throw invalid;
    }
    if (
      user.otpExpiresAt.getTime() < Date.now() ||
      user.otpAttempts >= OTP_MAX_ATTEMPTS
    ) {
      await this.clearOtp(user.id);
      throw invalid;
    }

    if (!(await bcrypt.compare(otp, user.otpHash))) {
      await this.repo.increment({ id: user.id }, 'otpAttempts', 1);
      throw invalid;
    }

    await this.repo.update(
      { id: user.id },
      {
        passwordHash: await bcrypt.hash(password, 12),
        otpHash: null,
        otpExpiresAt: null,
        otpAttempts: 0,
      },
    );
    return { message: 'Password updated. You can now sign in.' };
  }

  private clearOtp(id: string) {
    return this.repo.update(
      { id },
      { otpHash: null, otpExpiresAt: null, otpAttempts: 0 },
    );
  }
}
