import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { SecurityAuditEvent } from '../common/enums';
import { User } from './user.entity';

/**
 * Xavfsizlik auditi (append-only): login, parol, xodim CRUD.
 * company_id noma'lum login urinishlarida null bo'lishi mumkin
 * (shuning uchun BaseTenantEntity dan meros olmaydi).
 */
@Entity('security_audit_logs')
@Index(['companyId', 'createdAt'])
@Index(['companyId', 'event'])
export class SecurityAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid', nullable: true })
  companyId: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({
    type: 'enum',
    enum: SecurityAuditEvent,
    enumName: 'security_audit_event_enum',
  })
  event: SecurityAuditEvent;

  /** Muvaffaqiyatli amalmi (login fail = false). */
  @Column({ name: 'success', type: 'boolean', default: true })
  success: boolean;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actor_id' })
  actor: User | null;

  @Column({ name: 'actor_role', type: 'varchar', length: 50, nullable: true })
  actorRole: string | null;

  /** Login urinishidagi telefon (fail bo‘lsa ham). */
  @Column({
    name: 'phone_attempt',
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  phoneAttempt: string | null;

  /** Maqsad xodim (admin reset/create/update). */
  @Column({ name: 'target_user_id', type: 'uuid', nullable: true })
  targetUserId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'target_user_id' })
  targetUser: User | null;

  @Column({
    name: 'ip_address',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  ipAddress: string | null;

  @Column({
    name: 'user_agent',
    type: 'varchar',
    length: 512,
    nullable: true,
  })
  userAgent: string | null;

  /** Sabab / old-new o‘zgarishlar (jsonb). */
  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;
}
