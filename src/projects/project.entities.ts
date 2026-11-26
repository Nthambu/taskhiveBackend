import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ProjectStatus, ProjectType, TaskStatus } from '../common/enums.js';

@Entity('projects')
export class Project {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 160 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'text' })
  instructions: string;

  @Column({ type: 'varchar', length: 20 })
  type: ProjectType;

  @Column({ type: 'varchar', length: 20, default: ProjectStatus.Draft })
  status: ProjectStatus;

  /** What the worker earns per approved task, in whole KES. Paid by the client, never by the worker. */
  @Column({ type: 'int' })
  payPerTaskKes: number;

  /** Submissions faster than this are flagged for closer review. */
  @Column({ type: 'int', default: 10 })
  minSeconds: number;

  /** Valid labels for classification projects. */
  @Column({ type: 'jsonb', nullable: true })
  labels: string[] | null;

  @CreateDateColumn()
  createdAt: Date;
}

@Entity('tasks')
export class Task {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  projectId: string;

  /** The content to work on, e.g. { prompt, response } or { prompt, responseA, responseB }. */
  @Column({ type: 'jsonb' })
  payload: Record<string, unknown>;

  @Index()
  @Column({ type: 'varchar', length: 20, default: TaskStatus.Open })
  status: TaskStatus;

  @Column({ type: 'uuid', nullable: true })
  reservedBy: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  reservedUntil: Date | null;

  @CreateDateColumn()
  createdAt: Date;
}
