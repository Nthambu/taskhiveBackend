import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  type RawBodyRequest,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser, Public, Roles } from '../common/auth.decorators.js';
import { Role } from '../common/enums.js';
import type { User } from '../users/user.entity.js';
import {
  InitializePaymentDto,
  MarkPaidDto,
  RejectPayoutDto,
  RequestPayoutDto,
} from './payouts.dto.js';
import { PayoutsService } from './payouts.service.js';

@Controller('payouts')
export class PayoutsController {
  constructor(private readonly service: PayoutsService) {}

  /**
   * POST /payouts/initialize
   * Start the one-time Paystack activation-fee payment.
   * Returns { authorizationUrl, reference, amountKes }.
   * The frontend should redirect the user to authorizationUrl.
   */
  @Post('initialize')
  initializePayment(
    @CurrentUser() user: User,
    @Body() dto: InitializePaymentDto,
  ) {
    return this.service.initializePayment(dto, user);
  }

  /**
   * POST /payouts/verify
   * Called by the frontend after Paystack redirects back.
   * Verifies the transaction and activates the user's account.
   */
  @Post('verify')
  verifyPayment(
    @CurrentUser() user: User,
    @Body('reference') reference: string,
  ) {
    return this.service.verifyPayment(reference, user);
  }

  /**
   * POST /payouts/paystack/webhook
   * Paystack calls this on charge.success. Set the URL in the Paystack
   * dashboard (Settings → API Keys & Webhooks).
   */
  @Public()
  @HttpCode(200)
  @Post('paystack/webhook')
  paystackWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-paystack-signature') signature?: string,
  ) {
    return this.service.handlePaystackWebhook(req.rawBody, signature);
  }

  /** POST /payouts — request an M-Pesa withdrawal. */
  @Post()
  request(@CurrentUser() user: User, @Body() dto: RequestPayoutDto) {
    return this.service.request(user, dto);
  }

  /** GET /payouts/mine — the calling worker's payout history. */
  @Get('mine')
  mine(@CurrentUser() user: User) {
    return this.service.mine(user);
  }
}

@Roles(Role.Admin)
@Controller('admin/payouts')
export class AdminPayoutsController {
  constructor(private readonly service: PayoutsService) {}

  @Get()
  pending() {
    return this.service.listPending();
  }

  @Post(':id/mark-paid')
  markPaid(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MarkPaidDto,
  ) {
    return this.service.markPaid(id, dto);
  }

  @Post(':id/reject')
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectPayoutDto,
  ) {
    return this.service.reject(id, dto);
  }
}
