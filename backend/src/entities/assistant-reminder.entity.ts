import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Order } from './order.entity';

/**
 * AI yordamchi orqali qo'yilgan SHAXSIY eslatma — «menga soat 15:00 da
 * eslat: Sardorga qo'ng'iroq qilish». Xabar FAQAT qo'ygan odamga, bir marta
 * (`sent_at` atomar to'ldiriladi). Buyurtma ixtiyoriy — bosilganda ochiladi.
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

  @Column({ name: 'sent_at', type: 'timestamptz', nullable: true })
  sentAt: Date | null;
}
