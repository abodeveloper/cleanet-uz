import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { OrderItem } from './order-item.entity';
import { User } from './user.entity';

/**
 * Bir buyumni bir nechta yuvuvchi yuvishi mumkin. Har bir yuvuvchi-buyum
 * juftligi shu jadvalda saqlanadi.
 *
 * - `isLead` — asosiy (birinchi boshlagan) yuvuvchi; u yordamchilarni belgilaydi
 *   va qo'shilish so'rovlarini tasdiqlaydi.
 * - `approved` — false bo'lsa bu hali tasdiqlanmagan qo'shilish so'rovi (KPI olmaydi,
 *   yuvishni yakunlay olmaydi). Asosiy yuvuvchi yoki admin tasdiqlaydi.
 * - `share` — KPI ulushi (1 / faol yuvuvchilar soni), faqat `approved` bo'lganlarga.
 */
@Entity('order_item_washers')
@Index(['companyId', 'orderItemId', 'workerId'], { unique: true })
export class OrderItemWasher extends BaseTenantEntity {
  @Column({ name: 'order_item_id', type: 'uuid' })
  orderItemId: string;

  @ManyToOne(() => OrderItem, (item) => item.washers, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_item_id' })
  orderItem: OrderItem;

  @Column({ name: 'worker_id', type: 'uuid' })
  workerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'worker_id' })
  worker: User;

  @Column({ name: 'is_lead', type: 'boolean', default: false })
  isLead: boolean;

  /** false — tasdiqlanmagan qo'shilish so'rovi. */
  @Column({ type: 'boolean', default: true })
  approved: boolean;

  /** KPI ulushi (0–1). Teng yoki qo‘lda foiz. Tasdiqlanmaganlar uchun 0. */
  @Column({ type: 'decimal', precision: 6, scale: 4, default: 1 })
  share: string;
}
