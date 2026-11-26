import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { PayoutStatus } from '../common/enums.js';

@Entity('payout_requests')
export class PayoutRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  userId: string;

  /** The full amount the worker receives. There is no withdrawal fee. */
  @Column({ type: 'int' })
  amountKes: number;

  /** M-Pesa number in 254XXXXXXXXX format. */
  @Column({ type: 'varchar', length: 15 })
  phone: string;

  @Index()
  @Column({ type: 'varchar', length: 20, default: PayoutStatus.Pending })
  status: PayoutStatus;

  @Column({ type: 'varchar', length: 40, nullable: true })
  mpesaReceipt: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  failureReason: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  processedAt: Date | null;
}
