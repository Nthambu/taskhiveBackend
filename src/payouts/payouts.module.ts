import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WalletModule } from '../wallet/wallet.module.js';
import { ActivationPayment } from './activation-payment.entity.js';
import { PayoutRequest } from './payout-request.entity.js';
import {
  AdminPayoutsController,
  PayoutsController,
} from './payouts.controller.js';
import { PayoutsService } from './payouts.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([PayoutRequest, ActivationPayment]),
    WalletModule,
  ],
  controllers: [PayoutsController, AdminPayoutsController],
  providers: [PayoutsService],
  exports: [PayoutsService],
})
export class PayoutsModule {}
