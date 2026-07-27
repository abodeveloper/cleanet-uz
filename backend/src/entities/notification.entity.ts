import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { NotificationCategory } from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';

@Entity('notifications')
// Har bir foydalanuvchi uchun o'qilmaganlarni va oxirgi xabarlarni tez olish uchun.
@Index(['companyId', 'recipientId', 'isRead', 'createdAt'])
export class Notification extends BaseTenantEntity {
  @Column({ name: 'recipient_id', type: 'uuid' })
  recipientId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'recipient_id' })
  recipient: User;

  @Column({
    type: 'enum',
    enum: NotificationCategory,
    default: NotificationCategory.SYSTEM,
  })
  category: NotificationCategory;

  // Manba hodisa turi (masalan OrderActivityType qiymati). Frontend ikonka/filtrlash uchun ishlatadi.
  @Column({ type: 'varchar', length: 60 })
  type: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  body: string | null;

  // Deep-link va kontekst: { orderId, orderNumber, shortId, url, ... }
  @Column({ type: 'jsonb', nullable: true })
  data: Record<string, unknown> | null;

  // Xabarni yuzaga keltirgan foydalanuvchi (o'zining amali uchun bildirishnoma yaratmaymiz).
  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId: string | null;

  @Column({ name: 'is_read', type: 'boolean', default: false })
  isRead: boolean;

  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt: Date | null;
}
