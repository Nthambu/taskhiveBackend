import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '../common/auth.decorators.js';
import type { User } from '../users/user.entity.js';
import { WalletService } from './wallet.service.js';

@Controller('wallet')
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  @Get()
  summary(@CurrentUser() user: User) {
    return this.wallet.summary(user.id);
  }

  @Get('ledger')
  ledger(@CurrentUser() user: User) {
    return this.wallet.history(user.id);
  }
}
