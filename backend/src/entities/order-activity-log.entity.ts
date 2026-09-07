import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { OrderActivityType, OrderLifecycleStatus } from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';
import { User } from './user.entity';

@Entity('order_activity_logs')
@Index(['companyId', 'orderId', 'createdAt'])
// Buyum tarixi (admin buyum tafsiloti) — buyurtma bo'yicha indeks bor edi,
// buyum bo'yicha yo'q. Yozuvlarning ko'pi buyumga bog'lanmagan, shuning uchun
// qisman (partial) indeks.
@Index(
  'IDX_order_activity_logs_company_item_created',
  ['companyId', 'orderItemId', 'createdAt'],
  { where: '"order_item_id" IS NOT NULL' },
)
export class OrderActivityLog extends BaseTenantEntity {
  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @Column({ name: 'order_item_id', type: 'uuid', nullable: true })
  orderItemId: string | null;

  @ManyToOne(() => OrderItem, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'order_item_id' })
  orderItem: OrderItem | null;

  @Column({ name: 'short_id', type: 'varchar', length: 50, nullable: true })
  shortId: string | null;

  @Column({
    name: 'activity_type',
    type: 'enum',
    enum: OrderActivityType,
  })
  activityType: OrderActivityType;

  @Column({
    name: 'from_status',
    type: 'enum',
    enum: OrderLifecycleStatus,
    nullable: true,
  })
  fromStatus: OrderLifecycleStatus | null;

  @Column({
    name: 'to_status',
    type: 'enum',
    enum: OrderLifecycleStatus,
    nullable: true,
  })
  toStatus: OrderLifecycleStatus | null;

  @Column({ name: 'performed_by_id', type: 'uuid', nullable: true })
  performedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'performed_by_id' })
  performedBy: User | null;

  @Column({
    name: 'performed_by_role',
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  performedByRole: string | null;

  /**
   * Amal qaysi IP va qurilmadan bajarilgan. So'rov konteksti
   * (`TenantContext`) dan avtomatik olinadi — chaqiruvchi uzatmaydi.
   * Nizoda «kim» degan savolga qo'shimcha dalil.
   */
  @Column({ name: 'ip_address', type: 'varchar', length: 45, nullable: true })
  ipAddress: string | null;

  @Column({ name: 'user_agent', type: 'varchar', length: 512, nullable: true })
  userAgent: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;
}
