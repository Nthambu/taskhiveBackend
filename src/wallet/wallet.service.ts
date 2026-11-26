import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { type EntityManager, Repository } from 'typeorm';
import { LedgerType, SubmissionStatus } from '../common/enums.js';
import { LedgerEntry } from './ledger-entry.entity.js';

@Injectable()
export class WalletService {
  constructor(
    @InjectRepository(LedgerEntry)
    private readonly ledger: Repository<LedgerEntry>,
    private readonly config: ConfigService,
  ) {}

  get minPayoutKes(): number {
    return Number(this.config.get('MIN_PAYOUT_KES') ?? 500);
  }

  async balance(userId: string, manager?: EntityManager): Promise<number> {
    const repo = manager ? manager.getRepository(LedgerEntry) : this.ledger;
    const row = await repo
      .createQueryBuilder('l')
      .select('COALESCE(SUM(l.amountKes), 0)', 'sum')
      .where('l.userId = :userId', { userId })
      .getRawOne<{ sum: string }>();
    return Number(row?.sum ?? 0);
  }

  credit(
    manager: EntityManager,
    entry: {
      userId: string;
      amountKes: number;
      type: LedgerType;
      refType: string;
      refId: string;
      note?: string;
    },
  ) {
    return manager.save(
      LedgerEntry,
      manager.create(LedgerEntry, { ...entry, note: entry.note ?? null }),
    );
  }

  async summary(userId: string) {
    const [balance, earned, pending] = await Promise.all([
      this.balance(userId),
      this.ledger
        .createQueryBuilder('l')
        .select('COALESCE(SUM(l.amountKes), 0)', 'sum')
        .where('l.userId = :userId AND l.type = :type', {
          userId,
          type: LedgerType.TaskEarning,
        })
        .getRawOne<{ sum: string }>(),
      this.ledger.manager
        .createQueryBuilder()
        .select('COALESCE(SUM(s."payoutKes"), 0)', 'sum')
        .from('submissions', 's')
        .where('s."workerId" = :userId AND s.status = :status', {
          userId,
          status: SubmissionStatus.Pending,
        })
        .getRawOne<{ sum: string }>(),
    ]);
    return {
      currency: 'KES',
      balanceKes: balance,
      totalEarnedKes: Number(earned?.sum ?? 0),
      pendingReviewKes: Number(pending?.sum ?? 0),
      minPayoutKes: this.minPayoutKes,
      canWithdraw: balance >= this.minPayoutKes,
      /** Workers are never charged to work, unlock tasks or withdraw. */
      workerFeesKes: 0,
    };
  }

  history(userId: string, limit = 50) {
    return this.ledger.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: Math.min(limit, 200),
    });
  }
}
