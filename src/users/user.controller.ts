import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/auth.decorators.js';
import { ForgotPasswordDto, ResetPasswordDto } from './users.dto.js';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /**
   * POST /users/forgot-password  { email }
   * Emails a 6-digit code valid for 5 minutes. Always answers the same way,
   * whether or not the email is registered.
   */
  @Public()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @HttpCode(200)
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.users.verifyEmailAndSendOtp(dto.email);
  }

  /**
   * POST /users/reset-password  { email, otp, password }
   * Checks the code and sets the new password.
   */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(200)
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.users.updatePassword(dto.email, dto.password, dto.otp);
  }
}
