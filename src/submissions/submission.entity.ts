import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { SubmissionStatus } from '../common/enums.js';

@Entity('submissions')
@Index(['taskId', 'workerId'], { unique: true })
export class Submission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  taskId: string;

  @Index()
  @Column({ type: 'uuid' })
  projectId: string;

  @Index()
  @Column({ type: 'uuid' })
  workerId: string;

  @Column({ type: 'jsonb' })
  answer: Record<string, unknown>;

  @Column({ type: 'int', default: 0 })
  timeSpentSec: number;

  /** Set when the worker finished faster than the project's minimum time. */
  @Column({ type: 'boolean', default: false })
  flagged: boolean;

  @Index()
  @Column({ type: 'varchar', length: 20, default: SubmissionStatus.Pending })
  status: SubmissionStatus;

  /** Pay rate frozen at submission time so later rate changes never alter it. */
  @Column({ type: 'int' })
  payoutKes: number;

  @Column({ type: 'uuid', nullable: true })
  reviewerId: string | null;

  @Column({ type: 'text', nullable: true })
  reviewNote: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;
}
