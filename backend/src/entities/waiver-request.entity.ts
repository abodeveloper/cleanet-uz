import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { WaiverRequestStatus, WaiverType } from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Order } from './order.entity';
import { User } from './user.entity';

/** Haydovchi/yuvuvchi so‘ragan kechish — limitdan oshsa admin/kassir tasdiqlaydi. */
@Entity('waiver_requests')
@Index(['companyId', 'status'])
@Index(['orderId'])
export class WaiverRequest extends BaseTenantEntity {
  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @Column({ name: 'requested_by_id', type: 'uuid' })
  requestedById: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'requested_by_id' })
  requestedBy: User;

  @Column({ name: 'requested_by_role', type: 'varchar', length: 32 })
  requestedByRole: string;

  @Column({ type: 'decimal', precision: 14, scale: 2 })
  amount: string;

  @Column({ type: 'text' })
  reason: string;

  @Column({
    name: 'waive_type',
    type: 'enum',
    enum: WaiverType,
    nullable: true,
  })
  waiveType: WaiverType | null;

  @Column({
    type: 'enum',
    enum: WaiverRequestStatus,
    default: WaiverRequestStatus.PENDING,
  })
  status: WaiverRequestStatus;

  @Column({ name: 'reviewed_by_id', type: 'uuid', nullable: true })
  reviewedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewedBy: User | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @Column({ name: 'reject_reason', type: 'text', nullable: true })
  rejectReason: string | null;
}
