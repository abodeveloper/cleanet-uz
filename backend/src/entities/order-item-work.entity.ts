import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { OrderItem } from './order-item.entity';
import { User } from './user.entity';

/**
 * Buyumdagi sex ishi («Dazmol») — boshlangani va tugagani. Qayta yuvishda
 * o'chadi (ish yangidan qilinadi); haqi va tarixi `order_item_work_logs` da.
 */
@Entity('order_item_works')
@Index('UQ_order_item_works_item_addon', ['orderItemId', 'addonId'], {
  unique: true,
})
export class OrderItemWork extends BaseTenantEntity {
  @Column({ name: 'order_item_id', type: 'uuid' })
  orderItemId: string;

  @ManyToOne(() => OrderItem, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_item_id' })
  orderItem: OrderItem;

  /** `services.addons[].id` */
  @Column({ name: 'addon_id', type: 'uuid' })
  addonId: string;

  @Column({ type: 'varchar', length: 60 })
  name: string;

  @Column({ type: 'varchar', length: 20 })
  leg: string;

  @Column({ name: 'worker_id', type: 'uuid', nullable: true })
  workerId: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'worker_id' })
  worker: User | null;

  @Column({ name: 'started_at', type: 'timestamptz' })
  startedAt: Date;

  @Column({ name: 'done_at', type: 'timestamptz', nullable: true })
  doneAt: Date | null;
}
