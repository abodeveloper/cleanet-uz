import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import {
  CustomerFollowUpStatus,
  CustomerSatisfaction,
  FollowUpKind,
} from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Customer } from './customer.entity';
import { Order } from './order.entity';
import { User } from './user.entity';

@Entity('customer_follow_ups')
@Index(['companyId', 'kind', 'status', 'scheduledAt'])
@Index(['companyId', 'customerId'])
// Bitta buyurtmaga bitta sifat qo'ng'irog'i (dublikat oldini olish).
@Index('uq_quality_follow_up_per_order', ['orderId'], {
  unique: true,
  where: `"kind" = 'quality'`,
})
export class CustomerFollowUp extends BaseTenantEntity {
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  // Sotuv qo'ng'irog'ida — yaratgan operator. Sifat qo'ng'irog'ida null (jamoa navbati).
  @Column({ name: 'operator_id', type: 'uuid', nullable: true })
  operatorId: string | null;

  @Column({
    type: 'enum',
    enum: FollowUpKind,
    default: FollowUpKind.SALES,
  })
  kind: FollowUpKind;

  @Column({ name: 'scheduled_at', type: 'timestamptz' })
  scheduledAt: Date;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'reason_category', type: 'varchar', length: 64, nullable: true })
  reasonCategory: string | null;

  @Column({
    type: 'enum',
    enum: CustomerFollowUpStatus,
    default: CustomerFollowUpStatus.PENDING,
  })
  status: CustomerFollowUpStatus;

  // Sifat qo'ng'irog'i natijasi — mijoz bahosi (yakunlanganda to'ldiriladi).
  @Column({
    type: 'enum',
    enum: CustomerSatisfaction,
    nullable: true,
  })
  satisfaction: CustomerSatisfaction | null;

  // Mijoz norozilik/shikoyat bildirganmi (tez filtrlash uchun).
  /** Qo'ng'iroqdagi baho 1–5 — botdagi bilan bir shkala (bo'sh — eski yozuv). */
  @Column({ type: 'int', nullable: true })
  rating: number | null;

  @Column({ name: 'has_complaint', type: 'boolean', default: false })
  hasComplaint: boolean;

  @Column({ name: 'outcome_note', type: 'text', nullable: true })
  outcomeNote: string | null;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt: Date | null;

  @Column({ name: 'order_id', type: 'uuid', nullable: true })
  orderId: string | null;

  @ManyToOne(() => Customer, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'operator_id' })
  operator: User | null;

  @ManyToOne(() => Order, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'order_id' })
  order: Order | null;
}
