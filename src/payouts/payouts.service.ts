import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import axios, { type AxiosInstance } from 'axios';
import { DataSource, Repository } from 'typeorm';
import { LedgerType, PayoutStatus } from '../common/enums.js';
import { normalizeKenyanPhone } from '../common/phone.js';
import { User } from '../users/user.entity.js';
import { LedgerEntry } from '../wallet/ledger-entry.entity.js';
import { WalletService } from '../wallet/wallet.service.js';
import {
  ActivationPayment,
  ActivationPaymentStatus,
} from './activation-payment.entity.js';
import { PayoutRequest } from './payout-request.entity.js';
import type {
  InitializePaymentDto,
  MarkPaidDto,
  RejectPayoutDto,
  RequestPayoutDto,
} from './payouts.dto.js';

/** Shape of a successful Paystack verify response. */
interface PaystackVerifyData {
  status: string; // "success" | "failed" | "abandoned" etc.
  reference: string;
  amount: number; // in kobo
  customer: { email: string };
}

@Injectable()
export class PayoutsService {
  private readonly http: AxiosInstance;
  private readonly logger = new Logger(PayoutsService.name);
  private readonly paystackSecret =
    process.env.PAYSTACK_SECRET_KEY ?? process.env.SEC_KEY;

  constructor(
    @InjectRepository(PayoutRequest)
    private readonly payouts: Repository<PayoutRequest>,
    @InjectRepository(ActivationPayment)
    private readonly activationRepo: Repository<ActivationPayment>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly wallet: WalletService,
  ) {
    this.http = axios.create({
      baseURL: 'https://api.paystack.co',
      headers: {
        Authorization: `Bearer ${this.paystackSecret}`,
        'Content-Type': 'application/json',
      },
    });
  }

  // ── Activation payment ──────────────────────────────────────────────────

  /**
   * Step 1: Create a Paystack transaction for the one-time activation fee.
   * Returns the authorization URL the frontend should redirect the user to.
   */
  async initializePayment(dto: InitializePaymentDto, user: User) {
    if (user.activated) {
      throw new ConflictException('Your account is already activated');
    }

    const amountKes = Number(process.env.ACTIVATION_AMOUNT_KES ?? process.env.ACTIVATION_AMOUNT ?? 500);

    let paystackData: { authorization_url: string; reference: string };
    try {
      const { data } = await this.http.post<{
        status: boolean;
        data: { authorization_url: string; reference: string };
      }>('/transaction/initialize', {
        email: dto.email,
        amount: amountKes * 100, // kobo
        callback_url: process.env.FRONTEND_CALL_BACK_URL ?? process.env.FRONTENDURL,
        metadata: { userId: user.id },
      });
      paystackData = data.data;
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        const body = err.response?.data;
        throw new InternalServerErrorException(
          `Paystack error (HTTP ${status}): ${JSON.stringify(body)}`,
        );
      }
      throw new InternalServerErrorException(
        `Unexpected error: ${String(err)}`,
      );
    }

    const record = this.activationRepo.create({
      userId: user.id,
      reference: paystackData.reference,
      authorizationUrl: paystackData.authorization_url,
      amountKes,
    });
    await this.activationRepo.save(record);

    return {
      authorizationUrl: paystackData.authorization_url,
      reference: paystackData.reference,
      amountKes,
    };
  }

  /**
   * Step 2: After Paystack redirects back to the frontend, the frontend calls
   * this endpoint with the reference. We verify on Paystack, then flip
   * `user.activated = true` exactly once (idempotent if called twice).
   */
  async verifyPayment(reference: string, user: User) {
    if (user.activated) {
      return { activated: true, message: 'Account already activated' };
    }

    const record = await this.activationRepo.findOne({
      where: { reference, userId: user.id },
    });
    if (!record) {
      throw new NotFoundException('Payment record not found');
    }

    const result = await this.confirmActivationPayment(record);
    if (result !== 'success') {
      throw new BadRequestException(
        `Payment has not been completed (status: ${result})`,
      );
    }
    user.activated = true;
    return { activated: true, message: 'Account activated successfully' };
  }

  /**
   * Checks the user's pending activation payments with Paystack and activates
   * the account if one of them has been paid. Used by GET /auth/me so the
   * account activates even when the frontend never calls /payouts/verify.
   * Never throws: a Paystack outage must not break /auth/me.
   */
  async syncActivation(user: User): Promise<User> {
    if (user.activated) return user;

    const pending = await this.activationRepo.find({
      where: { userId: user.id, status: ActivationPaymentStatus.Pending },
      order: { createdAt: 'DESC' },
      take: 5,
    });
    for (const record of pending) {
      try {
        if ((await this.confirmActivationPayment(record)) === 'success') {
          user.activated = true;
          break;
        }
      } catch (err) {
        this.logger.warn(
          `Could not verify activation payment ${record.reference}: ${String(err)}`,
        );
      }
    }
    return user;
  }

  /**
   * Paystack webhook. The signature is an HMAC-SHA512 of the raw body with
   * the secret key. The transaction is still re-verified through the API.
   */
  async handlePaystackWebhook(rawBody: Buffer | undefined, signature?: string) {
    const secret = this.paystackSecret;
    if (!rawBody || !signature || !secret) {
      throw new UnauthorizedException('Invalid webhook signature');
    }
    const expected = createHmac('sha512', secret).update(rawBody).digest('hex');
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Invalid webhook signature');
    }

    const event = JSON.parse(rawBody.toString('utf8')) as {
      event?: string;
      data?: { reference?: string };
    };
    const reference = event.data?.reference;
    if (event.event !== 'charge.success' || !reference) {
      return { received: true };
    }
    const record = await this.activationRepo.findOne({ where: { reference } });
    if (record) {
      await this.confirmActivationPayment(record);
    }
    return { received: true };
  }

  /**
   * Verifies one activation payment with Paystack. On success marks the
   * payment and the user as activated in one transaction (safe to run more
   * than once, and concurrently). Returns Paystack's transaction status.
   */
  private async confirmActivationPayment(
    record: ActivationPayment,
  ): Promise<string> {
    if (record.status === ActivationPaymentStatus.Success) {
      await this.ds
        .getRepository(User)
        .update({ id: record.userId }, { activated: true });
      return 'success';
    }

    let txData: PaystackVerifyData;
    try {
      const { data } = await this.http.get<{
        status: boolean;
        data: PaystackVerifyData;
      }>(`/transaction/verify/${encodeURIComponent(record.reference)}`);
      txData = data.data;
    } catch {
      throw new InternalServerErrorException(
        'Failed to verify transaction with Paystack',
      );
    }

    if (txData.status !== 'success') {
      // "abandoned" / "ongoing" can still be completed, so only a definite
      // failure closes the record.
      if (txData.status === 'failed' || txData.status === 'reversed') {
        await this.activationRepo.update(
          { id: record.id, status: ActivationPaymentStatus.Pending },
          { status: ActivationPaymentStatus.Failed },
        );
      }
      return txData.status;
    }

    if (txData.amount < record.amountKes * 100) {
      this.logger.error(
        `Activation payment ${record.reference} underpaid: ${txData.amount} < ${record.amountKes * 100}`,
      );
      return 'underpaid';
    }

    await this.ds.transaction(async (m) => {
      await m
        .getRepository(ActivationPayment)
        .update({ id: record.id }, { status: ActivationPaymentStatus.Success });
      await m
        .getRepository(User)
        .update({ id: record.userId }, { activated: true });
    });
    record.status = ActivationPaymentStatus.Success;
    return 'success';
  }

  // ── M-Pesa payouts ───────────────────────────────────────────────────────

  /**
   * Debits the ledger immediately (inside a transaction that locks the user
   * row, so concurrent requests can't overspend) and queues the M-Pesa send.
   */
  async request(user: User, dto: RequestPayoutDto) {
    if (!user.activated) {
      throw new BadRequestException(
        'You must activate your account before making a withdrawal',
      );
    }

    const min = this.wallet.minPayoutKes;
    if (dto.amountKes < min) {
      throw new BadRequestException(`Minimum withdrawal is KES ${min}`);
    }
    const phone = normalizeKenyanPhone(dto.phone ?? user.phone ?? '');
    if (!phone) {
      throw new BadRequestException('Enter a valid Kenyan M-Pesa number');
    }

    return this.ds.transaction(async (m) => {
      await m
        .getRepository(User)
        .createQueryBuilder('u')
        .setLock('pessimistic_write')
        .where('u.id = :id', { id: user.id })
        .getOneOrFail();

      const open = await m.getRepository(PayoutRequest).exists({
        where: { userId: user.id, status: PayoutStatus.Pending },
      });
      if (open) {
        throw new ConflictException('You already have a withdrawal in progress');
      }

      const balance = await this.wallet.balance(user.id, m);
      if (dto.amountKes > balance) {
        throw new BadRequestException('Amount is more than your balance');
      }

      const payout = await m.save(
        PayoutRequest,
        m.create(PayoutRequest, {
          userId: user.id,
          amountKes: dto.amountKes,
          phone,
        }),
      );
      await this.wallet.credit(m, {
        userId: user.id,
        amountKes: -dto.amountKes,
        type: LedgerType.Payout,
        refType: 'payout',
        refId: payout.id,
      });
      return payout;
    });
  }

  mine(user: User) {
    return this.payouts.find({
      where: { userId: user.id },
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }

  // ── Admin ────────────────────────────────────────────────────────────────

  listPending() {
    return this.payouts.find({
      where: { status: PayoutStatus.Pending },
      order: { createdAt: 'ASC' },
    });
  }

  async markPaid(id: string, dto: MarkPaidDto) {
    const payout = await this.payouts.findOne({ where: { id } });
    if (!payout) throw new NotFoundException('Payout not found');
    if (payout.status !== PayoutStatus.Pending) {
      throw new ConflictException('Payout already processed');
    }
    payout.status = PayoutStatus.Paid;
    payout.mpesaReceipt = dto.mpesaReceipt;
    payout.processedAt = new Date();
    return this.payouts.save(payout);
  }

  /** A rejected payout returns the money to the worker's balance. */
  async reject(id: string, dto: RejectPayoutDto) {
    return this.ds.transaction(async (m) => {
      const payout = await m
        .getRepository(PayoutRequest)
        .createQueryBuilder('p')
        .setLock('pessimistic_write')
        .where('p.id = :id', { id })
        .getOne();
      if (!payout) throw new NotFoundException('Payout not found');
      if (payout.status !== PayoutStatus.Pending) {
        throw new ConflictException('Payout already processed');
      }
      payout.status = PayoutStatus.Rejected;
      payout.failureReason = dto.reason;
      payout.processedAt = new Date();
      await m.save(payout);
      await m.save(
        LedgerEntry,
        m.create(LedgerEntry, {
          userId: payout.userId,
          amountKes: payout.amountKes,
          type: LedgerType.PayoutReversal,
          refType: 'payout',
          refId: payout.id,
          note: dto.reason,
        }),
      );
      return payout;
    });
  }
}
