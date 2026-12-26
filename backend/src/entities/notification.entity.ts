import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { NotificationCategory } from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';

@Entity('notifications')
// Har bir foydalanuvchi uchun o'qilmaganlarni va oxirgi xabarlarni tez olish uchun.
@Index(['companyId', 'recipientId', 'isRead', 'createdAt'])
// Takrorlanmaslik: navbat (outbox) qayta urinsa, bir xil hodisadan bir xil
// odamga ikkinchi marta yozilmaydi. Manbasi yo'q (scheduler) xabarlarga
// tegmaydi — shuning uchun qisman indeks.
@Index(
  'UQ_notifications_source_recipient_type',
  ['sourceActivityId', 'recipientId', 'type'],
  { unique: true, where: '"source_activity_id" IS NOT NULL' },
)
@Index('IDX_notifications_repeat_key', ['recipientId', 'repeatKey'], {
  where: '"repeat_key" IS NOT NULL',
})
export class Notification extends BaseTenantEntity {
  /**
   * Xabarni yuzaga keltirgan jurnal yozuvi (`order_activity_logs.id`).
   * Vaqtli eslatmalarda (scheduler) manba hodisa yo'q — null.
   */
  @Column({ name: 'source_activity_id', type: 'uuid', nullable: true })
  sourceActivityId: string | null;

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

  /** Operatorning «Umumiy» yorlig'i — qo'ng'iroqcha soniga kirmaydi (`operator-tab.ts`). */
  @Column({ type: 'boolean', default: false })
  shared: boolean;

  /** Takrorlanadigan holat kaliti: yangi qator o'rniga shu qator yangilanadi. */
  @Column({ name: 'repeat_key', type: 'varchar', length: 60, nullable: true })
  repeatKey: string | null;
}
