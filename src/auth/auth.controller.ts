import { Body, Controller, Get, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, Public } from '../common/auth.decorators.js';
import { PayoutsService } from '../payouts/payouts.service.js';
import type { User } from '../users/user.entity.js';
import { LoginDto, RegisterDto } from './auth.dto.js';
import { AuthService, toPublicUser } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly payouts: PayoutsService,
  ) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Get('me')
  async me(@CurrentUser() user: User) {
    // Activates the account here if a pending Paystack payment has gone through.
    return toPublicUser(await this.payouts.syncActivation(user));
  }
}
