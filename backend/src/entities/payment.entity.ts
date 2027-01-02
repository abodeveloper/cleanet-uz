import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { PaymentMethod, PaymentStatus, PaymentType } from '../common/enums';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Order } from './order.entity';
import { User } from './user.entity';
import { MoneyPlace } from './money-place.entity';

@Entity('payments')
// Bu jadvalda PK'dan boshqa indeks yo'q edi — kassa va hisobotlar butun
// jadvalni skanerlardi.
@Index('IDX_payments_order', ['orderId'])
@Index('IDX_payments_company_status_created', [
  'companyId',
  'status',
  'createdAt',
])
@Index(
  'IDX_payments_company_collected_status',
  ['companyId', 'collectedById', 'status'],
  { where: '"collected_by_id" IS NOT NULL' },
)
@Index('IDX_payments_company_created', ['companyId', 'createdAt'])
export class Payment extends BaseTenantEntity {
  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, (order) => order.payments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: string;

  @Column({ name: 'payment_method', type: 'enum', enum: PaymentMethod })
  paymentMethod: PaymentMethod;

  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.COMPLETED,
  })
  status: PaymentStatus;

  @Column({
    type: 'enum',
    enum: PaymentType,
    default: PaymentType.ORDER,
  })
  type: PaymentType;

  @Column({ name: 'collected_by_id', type: 'uuid', nullable: true })
  collectedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'collected_by_id' })
  collectedBy: User | null;

  @Column({ name: 'confirmed_by_id', type: 'uuid', nullable: true })
  confirmedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'confirmed_by_id' })
  confirmedBy: User | null;

  @Column({ name: 'confirmed_at', type: 'timestamptz', nullable: true })
  confirmedAt: Date | null;

  /** Click (qo‘lda) to'lovi uchun chek (kvitansiya) rasmi URL'i (ixtiyoriy). */
  @Column({ name: 'receipt_url', type: 'text', nullable: true })
  receiptUrl: string | null;

  /**
   * Onlayn to'lov: `external_provider` = 'click' yoki 'rahmat' (`ONLINE_PAY_PROVIDERS`).
   * Qo‘lda yozilgan Click da bo‘sh — kassa handover shu bilan ajratiladi.
   */
  @Column({
    name: 'external_provider',
    type: 'varchar',
    length: 32,
    nullable: true,
  })
  externalProvider: string | null;

  /** Click `click_trans_id`; Rahmat'da — oxirgi (to'langach: to'langan) hisob `uuid` si. */
  @Column({ name: 'external_id', type: 'varchar', length: 128, nullable: true })
  externalId: string | null;

  /** Click Prepare `merchant_prepare_id`. */
  @Column({
    name: 'external_prepare_id',
    type: 'bigint',
    nullable: true,
  })
  externalPrepareId: string | null;

  /**
   * Rahmat to'lov sahifasi. Summa Rahmat tomonda QOTIB turadi, shuning uchun
   * hisob faqat mijoz havolani bosganda ochiladi va `external_amount` bilan
   * solishtiriladi: bizda summa o'zgargan bo'lsa keyingi bosishda yangisi ochiladi.
   */
  @Column({ name: 'external_url', type: 'text', nullable: true })
  externalUrl: string | null;

  @Column({ name: 'external_amount', type: 'decimal', precision: 12, scale: 2, nullable: true })
  externalAmount: string | null;

  @Column({ name: 'external_expires_at', type: 'timestamptz', nullable: true })
  externalExpiresAt: Date | null;

  /** Rahmat'dan oxirgi marta holat so'ralgan payt (`RahmatReconcileService`). */
  @Column({ name: 'external_checked_at', type: 'timestamptz', nullable: true })
  externalCheckedAt: Date | null;

  /**
   * Rahmat bilan bizdagi holat FARQ qilsa: `unconfirmed` — Rahmat'da to'langan
   * ko'rinadi, xabari kelmagan; `reverted` — bizda to'langan, Rahmat'da
   * qaytarilgan; `unmatched` — Rahmat'da to'langan, bizda yozib bo'lmaydi;
   * `unchecked` — to'langan, Rahmat holatini aytmadi (ko'rsatilmaydi). Pul
   * o'zicha tuzatilmaydi — rahbar sozlamada ko'radi va o'zi hal qiladi.
   */
  @Column({ name: 'external_issue', type: 'varchar', length: 32, nullable: true })
  externalIssue: string | null;

  /**
   * Qo'lda kiritilgan Click (kartaga o'tkazma) — mijoz QAYSI kartaga
   * o'tkazgani (`money_places`, turi `card`). Pul daftarda o'sha kartaga
   * tushadi. Bo'sh — eski yozuv yoki karta tanlanmagan: umumiy «Click».
   * Onlayn Click'da har doim bo'sh (pul merchant hisobiga tushadi).
   */
  @Column({ name: 'place_id', type: 'uuid', nullable: true })
  placeId: string | null;

  // FK ataylab yo'q: karta arxivlanadi, o'chirilmaydi — bog'lanish faqat o'qish uchun.
  @ManyToOne(() => MoneyPlace, { nullable: true, createForeignKeyConstraints: false })
  @JoinColumn({ name: 'place_id' })
  place: MoneyPlace | null;

  /**
   * NAQD to'lov qaysi kassaga tushgani. Daftarga birinchi yozilganda
   * `LedgerService.post()` to'ldiradi va keyin O'ZGARMAYDI (`update: false`
   * — `save()` xotiradagi eski nusxa bilan uni bo'shatib yubormasin).
   * Ilgari kassa hech qayerda saqlanmas, daftar qayta qurilganda xodimning
   * HOZIRGI rolidan aniqlanardi: kassir boshqa rolga o'tsa, eski tushumlari
   * boshqa kassaga ko'chib ketardi. `place_id` dan ataylab alohida — u
   * faqat kartaga o'tkazmaning kartasi.
   */
  @Column({ name: 'cash_place_id', type: 'uuid', nullable: true, update: false })
  cashPlaceId: string | null;

  /**
   * Yig'gan xodim «Topshirdim» bosgan payt (naqd). Faqat dalil — pul kassir
   * qabul qilganda o'tadi. `update: false`: qabul qilayotgan `save()` shu
   * orada bosilgan belgini o'chirib yubormasin (`CashHandoverService` yozadi).
   */
  @Column({
    name: 'handed_over_at',
    type: 'timestamptz',
    nullable: true,
    update: false,
  })
  handedOverAt: Date | null;

  /** To'lovni tizimga kiritgan (qayd etgan) foydalanuvchi. */
  @Column({ name: 'recorded_by_id', type: 'uuid', nullable: true })
  recordedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'recorded_by_id' })
  recordedBy: User | null;
}
