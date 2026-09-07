import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { OutboxStatus } from '../common/enums';
import { OutboxConsumer } from '../common/outbox/outbox-consumer';
import { OrderActivityLog } from './order-activity-log.entity';

/**
 * Hodisa yetkazish navbati (transactional outbox).
 *
 * MUAMMO: hodisa `EventEmitter2` orqali jarayon ICHIDA tarqalardi. Tinglovchi
 * xato bersa (hammasi xatoni yutardi) yoki jarayon commit bilan yetkazish
 * orasida o'lsa — ish butunlay yo'qolardi va buni hech kim bilmasdi. Domen
 * jurnali ishonchli, undan chiqadigan ish esa emas edi.
 *
 * YECHIM: jurnal yozuvi bilan BIR TRANZAKSIYADA shu navbatga qator qo'yiladi.
 * Commitdan keyin ikki yo'l bir xil qatorni ishlaydi:
 *  - tez yo'l — o'sha zahoti in-process hodisa (kechikish past);
 *  - zaxira yo'l — cron, `pending` va muddati kelgan qatorlarni oladi.
 * Qator ATOMAR egallanadi (`pending → processing`), shuning uchun ikki yo'l
 * bir ishni ikki marta bajarmaydi.
 *
 * Har ISTE'MOLCHI o'z qatorini oladi (`consumer`): bildirishnoma yiqilsa
 * sifat qo'ng'irog'i ta'sirlanmaydi va faqat yiqilgani qayta uriniladi.
 *
 * Hodisa MAZMUNI bu yerda saqlanmaydi — u `order_activity_logs` da turibdi.
 * Nusxa ko'chirish ikki manba yaratardi va ular vaqt o'tib ajralib qolardi.
 *
 * Nega alohida jadval, `order_activity_logs` ga ustun emas: jurnal — nizoda
 * DALIL, u bir marta yoziladi va boshqa tegilmaydi. Yetkazish holati esa har
 * urinishda o'zgaradi. Saqlash muddatlari ham boshqacha (yetkazilgan qator
 * tez tozalanadi, dalil qoladi).
 */
@Entity('event_outbox')
// Zaxira yo'l faqat shu qatorlarni qidiradi — qisman indeks kichik qoladi.
// Predikat Postgres SAQLAGAN shaklda yozilgan (`status = ANY (ARRAY[...])`);
// `status IN (...)` deb yozilsa `migration:generate` indeksni har safar
// «o'zgargan» deb bilib, o'chirib-qayta yaratish migratsiyasini chiqaradi.
@Index('IDX_event_outbox_due', ['status', 'nextAttemptAt'], {
  where:
    "status = ANY (ARRAY['pending'::event_outbox_status_enum, 'processing'::event_outbox_status_enum])",
})
// Bir jurnal yozuvi + bir iste'molchi = bitta qator.
@Index('IDX_event_outbox_activity_consumer', ['activityLogId', 'consumer'], {
  unique: true,
})
export class EventOutbox extends BaseTenantEntity {
  @Column({ name: 'activity_log_id', type: 'uuid' })
  activityLogId: string;

  @ManyToOne(() => OrderActivityLog, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'activity_log_id' })
  activityLog: OrderActivityLog;

  /** Qatorni kim ishlaydi. */
  @Column({ type: 'enum', enum: OutboxConsumer })
  consumer: OutboxConsumer;

  @Column({
    type: 'enum',
    enum: OutboxStatus,
    default: OutboxStatus.PENDING,
  })
  status: OutboxStatus;

  /** Nechta urinish bo'ldi (birinchi urinishdan oldin 0). */
  @Column({ type: 'int', default: 0 })
  attempts: number;

  /** Zaxira yo'l shu vaqtdan keyin oladi (backoff). */
  @Column({
    name: 'next_attempt_at',
    type: 'timestamptz',
    default: () => 'now()',
  })
  nextAttemptAt: Date;

  /** Oxirgi xato — nima uchun yetkazilmagani ko'rinib tursin. */
  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError: string | null;

  @Column({ name: 'delivered_at', type: 'timestamptz', nullable: true })
  deliveredAt: Date | null;
}
