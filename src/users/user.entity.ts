import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Role, UserStatus } from '../common/enums.js';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 255 })
  email: string;

  @Column({ type: 'varchar', length: 100 })
  passwordHash: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  fullName: string | null;

  /** Kenyan mobile in 254XXXXXXXXX format. */
  @Column({ type: 'varchar', length: 15, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 20, default: Role.Worker })
  role: Role;

  @Column({ type: 'varchar', length: 20, default: UserStatus.Active })
  status: UserStatus;

  /** True once the worker has passed the (free) qualification test. */
  @Column({ type: 'boolean', default: false })
  qualified: boolean;

  /**
   * True once the worker has paid the one-time activation fee via Paystack.
   * The frontend uses this flag to decide which page to show after login/signup.
   */
  @Column({ type: 'boolean', default: false })
  activated: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
