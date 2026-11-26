import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { LedgerType, PayoutStatus } from '../common/enums.js';
import { normalizeKenyanPhone } from '../common/phone.js';
import { User } from '../users/user.entity.js';
import { LedgerEntry } from '../wallet/ledger-entry.entity.js';
import { WalletService } from '../wallet/wallet.service.js';
import { PayoutRequest } from './payout-request.entity.js';
import type {
  MarkPaidDto,
  RejectPayoutDto,
  RequestPayoutDto,
} from './payouts.dto.js';

@Injectable()
export class PayoutsService {
  constructor(
    @InjectRepository(PayoutRequest)
    private readonly payouts: Repository<PayoutRequest>,
    @InjectDataSource() private readonly ds: DataSource,
    private readonly wallet: WalletService,
  ) {}

  /**
   * Debits the ledger immediately (inside a transaction that locks the user
   * row, so concurrent requests can't overspend) and queues the M-Pesa send.
   */
  async request(user: User, dto: RequestPayoutDto) {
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

  // ---- Admin -------------------------------------------------------------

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

  /** A failed or rejected payout returns the money to the worker's balance. */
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
