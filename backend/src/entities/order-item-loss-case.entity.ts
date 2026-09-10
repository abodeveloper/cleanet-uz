import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import {
  LossCaseKind,
  LossCaseOutcome,
  LossCaseStatus,
  OrderLifecycleStatus,
} from '../common/enums';
import { Order } from './order.entity';
import { OrderItem } from './order-item.entity';
import { User } from './user.entity';

/**
 * YO'QOTISH ISHI — buyum yo'qolganda ochiladigan tergov.
 *
 * Nega buyumdagi ustun emas, alohida jadval:
 *
 * 1. **Buyum bir necha marta yo'qolishi mumkin.** «Topildi» bosilganda
 *    `markItemFound` `lost_at` / `lost_from_status` / `lost_by_id` ni
 *    tozalaydi — ustunlarda faqat OXIRGI yo'qotish qolardi va oldingisi
 *    izsiz yo'qolardi. Bu aynan bosqich vaqtlaridagi tuzoq (`washing_started_at`
 *    qayta yuvishda tozalanadi), o'sha sababdan bu yerda ham har yo'qotish
 *    o'z QATORI bilan turadi.
 * 2. **Yo'qotish buyum topilgach ham tugamaydi.** Ish topilish natijasi bilan
 *    yopiladi va hisobotda qoladi — «nechta yo'qoldi, nechtasi topildi»
 *    degan savolga javob shu yerdan chiqadi. Ilgari topilgan buyum
 *    hisobotdan butunlay yo'qolardi (`item_status = 'lost'` filtri).
 *
 * MAS'UL XODIM ustuni ATAYLAB YO'Q. Ilgari ish kimgadir biriktirilardi va
 * holat «tergovda» bo'lib qolardi, lekin biriktirish hech narsani
 * harakatga keltirmasdi: gilamni baribir o'sha odam izlar, qaror esa
 * `LOSS_RESOLVE` huquqidagi hamma odamda qolar edi. Ya'ni ustun ishning
 * holatini emas, tugma bosilganini saqlardi. Javobgarlik izi jurnalda va
 * `closed_by_id` da qoladi — kim yopgan bo'lsa, qaror o'shanikidir.
 *
 * PUL bu yerda DUBLIKAT QILINMAYDI: tovon — `expenses` (`COMPENSATION`),
 * jarima — `payroll_adjustments` (`LOST_ITEM`). Ikkalasi `loss_case_id`
 * bilan ishga bog'lanadi, summa esa har doim o'sha jadvallardan hisoblanadi.
 */
@Entity('order_item_loss_cases')
@Index(['companyId', 'status', 'createdAt'])
@Index(['companyId', 'orderItemId'])
export class OrderItemLossCase extends BaseTenantEntity {
  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @Column({ name: 'order_item_id', type: 'uuid' })
  orderItemId: string;

  @ManyToOne(() => OrderItem, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_item_id' })
  orderItem: OrderItem;

  @Column({
    type: 'enum',
    enum: LossCaseKind,
    default: LossCaseKind.LOST,
  })
  kind: LossCaseKind;

  /** Buyum qaysi bosqichdan yo'qolgan — qidirish shu yerdan boshlanadi. */
  @Column({
    name: 'from_status',
    type: 'enum',
    enum: OrderLifecycleStatus,
    nullable: true,
  })
  fromStatus: OrderLifecycleStatus | null;

  /** Yo'qolish paytida yozilgan izoh (buyumdagi `lost_reason` nusxasi). */
  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @Column({
    type: 'enum',
    enum: LossCaseStatus,
    default: LossCaseStatus.OPEN,
  })
  status: LossCaseStatus;

  /**
   * Tergov muddati — `loss_investigation_days` sozlamasidan hisoblanadi.
   * Bo'sh (sozlama 0) — muddat belgilanmagan, eslatma yuborilmaydi.
   */
  @Column({ name: 'due_at', type: 'timestamp', nullable: true })
  dueAt: Date | null;

  /** Yopishda MAJBURIY. Ochiq ishda har doim bo'sh. */
  @Column({
    type: 'enum',
    enum: LossCaseOutcome,
    nullable: true,
  })
  outcome: LossCaseOutcome | null;

  /** Xulosa matni — yopishda majburiy (pul esa hech qachon majburiy emas). */
  @Column({ type: 'text', nullable: true })
  conclusion: string | null;

  @Column({ name: 'opened_at', type: 'timestamp' })
  openedAt: Date;

  @Column({ name: 'opened_by_id', type: 'uuid', nullable: true })
  openedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'opened_by_id' })
  openedBy: User | null;

  @Column({ name: 'closed_at', type: 'timestamp', nullable: true })
  closedAt: Date | null;

  @Column({ name: 'closed_by_id', type: 'uuid', nullable: true })
  closedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'closed_by_id' })
  closedBy: User | null;

  /**
   * Kechikkan ish eslatmasi oxirgi marta qachon yuborilgan — kunlik
   * eslatma bir kunda ikki marta ketmasin.
   */
  @Column({ name: 'last_reminder_at', type: 'timestamp', nullable: true })
  lastReminderAt: Date | null;
}
