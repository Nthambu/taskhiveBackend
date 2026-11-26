import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('qualification_questions')
export class QualificationQuestion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 60 })
  skill: string;

  @Column({ type: 'text' })
  prompt: string;

  @Column({ type: 'jsonb' })
  options: string[];

  @Column({ type: 'int' })
  correctIndex: number;

  @Column({ type: 'boolean', default: true })
  active: boolean;
}

@Entity('qualification_attempts')
export class QualificationAttempt {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'int' })
  correct: number;

  @Column({ type: 'int' })
  total: number;

  @Column({ type: 'boolean' })
  passed: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
