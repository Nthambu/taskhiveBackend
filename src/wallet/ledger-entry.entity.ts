import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { LedgerType } from '../common/enums.js';

/**
 * Append-only ledger. A worker's balance is the SUM of amountKes over their
 * entries; nothing is ever updated or deleted. The unique index makes crediting
 * the same submission or payout twice impossible.
 */
@Entity('ledger_entries')
@Index(['type', 'refType', 'refId'], { unique: true })
export class LedgerEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  userId: string;

  /** Signed whole Kenyan shillings: credits positive, payouts negative. */
  @Column({ type: 'int' })
  amountKes: number;

  @Column({ type: 'varchar', length: 30 })
  type: LedgerType;

  @Column({ type: 'varchar', length: 30, nullable: true })
  refType: string | null;

  @Column({ type: 'uuid', nullable: true })
  refId: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  note: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
