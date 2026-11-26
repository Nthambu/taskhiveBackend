import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WalletModule } from '../wallet/wallet.module.js';
import { PayoutRequest } from './payout-request.entity.js';
import {
  AdminPayoutsController,
  PayoutsController,
} from './payouts.controller.js';
import { PayoutsService } from './payouts.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([PayoutRequest]), WalletModule],
  controllers: [PayoutsController, AdminPayoutsController],
  providers: [PayoutsService],
})
export class PayoutsModule {}
