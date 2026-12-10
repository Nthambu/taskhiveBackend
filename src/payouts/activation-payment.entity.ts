import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum ActivationPaymentStatus {
  Pending = 'pending',
  Success = 'success',
  Failed = 'failed',
}

/**
 * Tracks every Paystack initialization for the one-time activation fee.
 * On a successful Paystack webhook / verify call the row is flipped to
 * "success" and the linked user's `activated` flag is set to true.
 */
@Entity('activation_payments')
export class ActivationPayment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  userId: string;

  /** Paystack transaction reference (e.g. "7PVGX8MEk85tgeEaYr"). */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 100 })
  reference: string;

  /** Authorization URL returned by Paystack — redirect the user here. */
  @Column({ type: 'varchar', length: 500 })
  authorizationUrl: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: ActivationPaymentStatus.Pending,
  })
  status: ActivationPaymentStatus;

  /** Amount charged in KES (not kobo). */
  @Column({ type: 'int' })
  amountKes: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
