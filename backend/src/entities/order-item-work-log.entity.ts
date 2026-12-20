import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { WorkLogRole, WorkLogStatus } from '../common/enums';
import { OrderItem } from './order-item.entity';
import { User } from './user.entity';
import { PayrollAdjustment } from './payroll-adjustment.entity';

/**
 * Bajarilgan ish jurnali — har bir yuvuvchi/qadoqlovchining har bir YAKUNLANGAN
 * urinishi shu yerda DOIMIY saqlanadi (jonli `order_item_washers` dan farqli o'laroq,
 * bu qayta yuvishda o'chirilmaydi).
 *
 * - Buyum yuvib/qadoqlab bo'linganda har bir faol ishchi uchun `COUNTED` yozuv yaraladi.
 * - Buyum qayta yuvishga qaytarilsa, o'sha buyumning `COUNTED` yozuvlari `RETURNED` ga
 *   o'tadi (o'chirilmaydi) — ish "Bajarilgan"da qoladi, ammo KPI'ga hisoblanmaydi.
 * - Yana yuvib bo'linganda YANGI `COUNTED` yozuv yaraladi (bir ishchida bir buyum bo'yicha
 *   ikkita yozuv bo'lishi mumkin: biri qaytgan, biri hisoblangan).
 */
@Entity('order_item_work_logs')
@Index(['companyId', 'workerId', 'role'])
@Index(['companyId', 'orderItemId'])
export class OrderItemWorkLog extends BaseTenantEntity {
  @Column({ name: 'order_item_id', type: 'uuid' })
  orderItemId: string;

  @ManyToOne(() => OrderItem, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_item_id' })
  orderItem: OrderItem;

  @Column({ name: 'order_id', type: 'uuid' })
  orderId: string;

  @Column({ name: 'worker_id', type: 'uuid' })
  workerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'worker_id' })
  worker: User;

  @Column({ type: 'enum', enum: WorkLogRole })
  role: WorkLogRole;

  /** Faqat `EXTRA` da: ishning nomi va katalogdagi `id` si. */
  @Column({ name: 'work_name', type: 'varchar', length: 60, nullable: true })
  workName: string | null;

  @Column({ name: 'work_id', type: 'uuid', nullable: true })
  workId: string | null;

  /** KPI ulushi (yakunlangan paytdagi faol ishchilar orasidagi ulush). */
  @Column({ type: 'decimal', precision: 6, scale: 4, default: 1 })
  share: string;

  /**
   * Yakunlangandagi birlik tarifi (so'm/m²|dona|kg) — per_unit modeli.
   * Keyin xizmat tarifi o'zgarsa ham shu qiymat bilan hisoblanadi.
   */
  @Column({
    name: 'unit_rate',
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
  })
  unitRate: string | null;

  /**
   * Yakunlangandagi foiz — percent modeli.
   * null = per_unit yoki eski (snapshot yo'q) yozuv.
   */
  @Column({
    name: 'percent',
    type: 'decimal',
    precision: 6,
    scale: 2,
    nullable: true,
  })
  percent: string | null;

  /**
   * ESKI (o'qilmaydi). Rag'bat ilgari shu yerga yozilib buyurtma bilan
   * tushardi; endi u o'z kuniga mukofot (`payroll_adjustments`).
   */
  @Column({
    name: 'bonus_unit_rate',
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
  })
  bonusUnitRate: string | null;

  /** Qaysi rag'bat natijasidan — bekor qilishda topish uchun. */
  @Column({ name: 'incentive_award_id', type: 'uuid', nullable: true })
  incentiveAwardId: string | null;

  @Column({
    name: 'status',
    type: 'enum',
    enum: WorkLogStatus,
    default: WorkLogStatus.COUNTED,
  })
  status: WorkLogStatus;

  /**
   * Ish qachondan beri mumkin edi (`stepReadyAt`) va qachon boshlangan.
   * Buyumdagi vaqtlar qayta yuvishda ustidan yoziladi — me'yor va tahlil
   * uchun tarix shu yerda. Bo'sh — eski yozuv; taxmin yozilmaydi.
   */
  @Column({ name: 'ready_at', type: 'timestamptz', nullable: true })
  readyAt: Date | null;

  @Column({ name: 'started_at', type: 'timestamptz', nullable: true })
  startedAt: Date | null;

  @Column({ name: 'completed_at', type: 'timestamptz' })
  completedAt: Date;

  /** Qayta yuvishga qaytarilgan payt (RETURNED bo'lsa). */
  @Column({ name: 'returned_at', type: 'timestamptz', nullable: true })
  returnedAt: Date | null;

  /** Kim qaytargan (rol) va sababi — RETURNED yozuvlar uchun. */
  @Column({
    name: 'returned_by_role',
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  returnedByRole: string | null;

  /** Kim qaytargan (foydalanuvchi) — qayta yuvish tarixida ism ko'rsatish uchun. */
  @Column({ name: 'returned_by_id', type: 'uuid', nullable: true })
  returnedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'returned_by_id' })
  returnedBy: User | null;

  @Column({ name: 'rewash_reason', type: 'text', nullable: true })
  rewashReason: string | null;

  /** Qaytarishdagi asosiy kategoriya (chart). */
  @Column({
    name: 'rewash_category',
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  rewashCategory: string | null;

  @Column({
    name: 'rewash_extra_categories',
    type: 'jsonb',
    default: () => "'[]'::jsonb",
  })
  rewashExtraCategories: string[];

  /**
   * Qaytish paytida «Limit + jarima» oynasida (xodimning oxirgi N ta ishi)
   * bu NECHANCHI qaytish edi. Qaror o'sha paytda qilinadi va shu yerda
   * muhrlanadi: oyna keyingi ish bilan siljiydi, ya'ni keyin qayta
   * hisoblab bo'lmaydi. Bo'sh — eski (oylik limit) yoki limitsiz qaytish.
   */
  @Column({ name: 'rewash_window_ordinal', type: 'int', nullable: true })
  rewashWindowOrdinal: number | null;

  /** Ish haqi to'langan payt (payroll yopilganda). null = hali to'lanmagan. */
  @Column({ name: 'paid_at', type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  /** Qaysi payroll (oylik) da to'langani — ikki marta to'lamaslik uchun. */
  @Column({ name: 'payroll_id', type: 'uuid', nullable: true })
  payrollId: string | null;

  /**
   * ESKI yo'l: qayta yuvish jarimasi qaysi payroll da kesilgani.
   * Yangi yozuvlarda ishlatilmaydi — jarima endi qaytarish PAYTIDA
   * `payroll_adjustments` ga yoziladi (`penalty_adjustment_id`). Ustun
   * tarix uchun qoladi: yopilgan davrlar shu bog'lanish bilan o'qiladi.
   */
  @Column({ name: 'penalty_payroll_id', type: 'uuid', nullable: true })
  penaltyPayrollId: string | null;

  /**
   * Qaytarish uchun yozilgan jarima (hisobdan darhol ayiriladi).
   * `null` — jarima yozilmagan: sozlama o'chirilgan, bepul kvotaga
   * tushgan yoki eski (payroll orqali kesilgan) yozuv.
   *
   * Rahbar jarimani o'chirsa FK `SET NULL` qiladi — ya'ni yozuv
   * «jarimasiz» holatga qaytadi va izi jurnalda qoladi.
   */
  @Column({ name: 'penalty_adjustment_id', type: 'uuid', nullable: true })
  penaltyAdjustmentId: string | null;

  @ManyToOne(() => PayrollAdjustment, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'penalty_adjustment_id' })
  penaltyAdjustment: PayrollAdjustment | null;

  /**
   * Qayta yuvishga qaytganda shu ish uchun HISOBGA TUSHGAN pulning teskari
   * yozuvi (`rewash_pay_back`). Sex ishi ish tugagan kuni hisobga tushadi;
   * qaytgan kuni esa aynan o'sha summa ayiriladi — tarix o'zgarmaydi
   * (yuvilgan kunda +, qaytgan kunda −).
   *
   * Hisob-kitob QAYTARILGAN yozuvni FAQAT shu bog'lanish bo'lsa oladi:
   * eski qaytarilgan yozuvlar (qoida kiritilishidan oldin) hech qachon
   * hisobga tushmagan, ularni qayta sanash xodimga yo'q pulni berardi.
   */
  @Column({ name: 'pay_reversal_adjustment_id', type: 'uuid', nullable: true })
  payReversalAdjustmentId: string | null;

  @ManyToOne(() => PayrollAdjustment, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'pay_reversal_adjustment_id' })
  payReversalAdjustment: PayrollAdjustment | null;
}
