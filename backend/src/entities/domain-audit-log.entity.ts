import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { DomainAuditAction, DomainAuditEntityType } from '../common/enums';
import { User } from './user.entity';

/**
 * Domain audit (append-only): korxona/xizmat/tarif/mijoz o‘zgarishlari —
 * kim, qachon, nima (before/after snapshot).
 */
@Entity('domain_audit_logs')
@Index(['companyId', 'entityType', 'entityId'])
@Index(['companyId', 'createdAt'])
export class DomainAuditLog extends BaseTenantEntity {
  @Column({
    name: 'entity_type',
    type: 'enum',
    enum: DomainAuditEntityType,
    enumName: 'domain_audit_entity_type_enum',
  })
  entityType: DomainAuditEntityType;

  @Column({ name: 'entity_id', type: 'uuid' })
  entityId: string;

  @Column({
    type: 'enum',
    enum: DomainAuditAction,
    enumName: 'domain_audit_action_enum',
  })
  action: DomainAuditAction;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actor_id' })
  actor: User | null;

  @Column({ name: 'actor_role', type: 'varchar', length: 50, nullable: true })
  actorRole: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'jsonb', nullable: true })
  snapshot: Record<string, unknown> | null;
}
