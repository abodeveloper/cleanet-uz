import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Order } from './order.entity';

/**
 * AI yordamchi orqali qo'yilgan SHAXSIY eslatma — «menga soat 15:00 da
 * eslat: Sardorga qo'ng'iroq qilish». Xabar `user_id` ga: o'ziga yoki
 * (`created_by_id` bilan) hamkasbiga. Bir martaligi `sent_at` bilan yopiladi. Buyurtma ixtiyoriy — bosilganda ochiladi.
 */
@Entity('assistant_reminders')
@Index('IDX_assistant_reminders_due', ['sentAt', 'dueAt'])
export class AssistantReminder extends BaseTenantEntity {
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 300 })
  text: string;

  @Column({ name: 'order_id', type: 'uuid', nullable: true })
  orderId: string | null;

  @ManyToOne(() => Order, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'order_id' })
  order?: Order | null;

  /**
   * Murojaatga qo'yilgan eslatma («Murojaatlar» → «Eslatma qo'yish», masalan
   * «ertaga 10:00 da rasm yuborish») — bosilganda o'sha murojaat ochiladi.
   */
  @Column({ name: 'request_id', type: 'uuid', nullable: true })
  requestId: string | null;

  @Column({ name: 'due_at', type: 'timestamptz' })
  dueAt: Date;

  /** Matn emas, shu paytdagi raqam yuboriladi (`REPORT_KINDS`); bo'sh — oddiy eslatma. */
  @Column({ type: 'varchar', length: 24, nullable: true })
  report: string | null;

  /** Takror (`REMINDER_REPEATS`); bo'sh — bir marta. Takrorda `sent_at` bo'sh qoladi, `due_at` suriladi. */
  @Column({ type: 'varchar', length: 12, nullable: true })
  repeat: string | null;

  /** Oylik takrorning sanasi: 31 — qisqa oyda oxirgi kun, keyingi oyda yana 31. */
  @Column({ name: 'repeat_day', type: 'smallint', nullable: true })
  repeatDay: number | null;

  /** Hamkasbga qo'yilgan bo'lsa — qo'ygan odam; bo'sh — o'ziga qo'ygan. */
  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @Column({ name: 'sent_at', type: 'timestamptz', nullable: true })
  sentAt: Date | null;
}
