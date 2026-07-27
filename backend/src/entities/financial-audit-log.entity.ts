import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import {
  FinancialAuditAction,
  FinancialAuditEntityType,
} from '../common/enums';
import { User } from './user.entity';

/**
 * Moliyaviy audit jurnali (append-only): chiqim / xodim to'lovi / bonus-jarima /
 * to'lov yozuvlarining tahrir/o'chirish/tasdiqlash/refund amallari — kim, qachon,
 * nima. Defter (ledger) pul harakatini yozadi; bu esa "kim tegdi va nima
 * o'zgardi" izini beradi (o'chirilgan yozuvlar ham qoladi).
 */
@Entity('financial_audit_logs')
@Index(['companyId', 'entityType', 'entityId'])
@Index(['companyId', 'createdAt'])
export class FinancialAuditLog extends BaseTenantEntity {
  @Column({
    name: 'entity_type',
    type: 'enum',
    enum: FinancialAuditEntityType,
    enumName: 'financial_audit_entity_type_enum',
  })
  entityType: FinancialAuditEntityType;

  @Column({ name: 'entity_id', type: 'uuid' })
  entityId: string;

  @Column({
    type: 'enum',
    enum: FinancialAuditAction,
    enumName: 'financial_audit_action_enum',
  })
  action: FinancialAuditAction;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actor_id' })
  actor: User | null;

  @Column({ name: 'actor_role', type: 'varchar', length: 50, nullable: true })
  actorRole: string | null;

  /** Sabab/izoh (refund sababi, o'chirish izohi va h.k.). */
  @Column({ type: 'text', nullable: true })
  note: string | null;

  /** Amal paytidagi asosiy maydonlar snapshoti (jsonb). */
  @Column({ type: 'jsonb', nullable: true })
  snapshot: Record<string, unknown> | null;
}
