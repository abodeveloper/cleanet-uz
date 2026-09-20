import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';
import { PayrollEntry } from './payroll-entry.entity';

export enum PayrollStatus {
  DRAFT = 'draft',
  FINALIZED = 'finalized',
  VOIDED = 'voided',
}

/** Davr (hamma) yoki yakka xodim yopishi. */
export enum PayrollScope {
  PERIOD = 'period',
  WORKER = 'worker',
}

/**
 * To'lov guruhi (pay group) — bir xil qoida va bir xil jadval bilan
 * yopiladigan xodimlar to'plami. Sanoatda standart tushuncha: guruhlash
 * birinchi navbatda HAQ TURI va chastota bo'yicha qilinadi.
 *
 * Nega kerak: oklad OY birligida o'lchanadi va faqat oy chegarasida to'g'ri
 * mutanosiblanadi; kunlik tarif esa `tarif × ishlangan kun`, ya'ni istalgan
 * oraliqda to'g'ri. Ikkalasini bitta yopishga qo'shish okladchini oy
 * o'rtasida «yarim oylik» bilan qoldirar, uzun davrda esa bir oy pulini
 * yo'qotardi.
 *
 * To'lov CHASTOTASI bu bilan bog'liq emas: qonun bo'yicha ish haqi yarim
 * oyda kamida bir marta to'lanadi (avans + yakuniy), bu esa hisob emas,
 * TO'LOV — u xodim hisobi qoldig'i orqali alohida ishlaydi.
 */
export enum PayGroup {
  /** Oklad oladiganlar — faqat oy chegarasida yopiladi. */
  MONTHLY = 'monthly',
  /** Kunlik tarif — istalgan oraliqda. */
  DAILY = 'daily',
  /** «Faqat ish» (oklad yo'q) — istalgan oraliqda. */
  WORK_ONLY = 'work_only',
  /**
   * ESKI qiymat: kunlik va «faqat ish» bitta guruhda edi. Yangi yopishlarda
   * ishlatilmaydi, lekin mavjud yozuvlar o'qilishi uchun enum'da QOLADI
   * (Postgres'da qiymatni olib tashlash o'sha qatorlarni o'qilmas qiladi).
   * Kesishma tekshiruvi uni ikkala yangi guruh bilan ham to'qnashtiradi.
   */
  WORK = 'work',
}

/**
 * Oylik (payroll) yopish — ma'lum davr uchun ishchilar haqi snapshot qilinadi.
 * Yopilganda SALARY xarajati yaraladi va ish yozuvlari "to'langan" belgilanadi.
 */
@Entity('payrolls')
@Index(['companyId', 'createdAt'])
export class Payroll extends BaseTenantEntity {
  @Column({ name: 'period_from', type: 'timestamptz' })
  periodFrom: Date;

  @Column({ name: 'period_to', type: 'timestamptz' })
  periodTo: Date;

  /**
   * period — kompaniya davri (bir nechta xodim).
   * worker — faqat bitta xodim (vaqtinchalik yoki erta hisob-kitob).
   */
  @Column({
    name: 'scope',
    type: 'enum',
    enum: PayrollScope,
    enumName: 'payrolls_scope_enum',
    default: PayrollScope.PERIOD,
  })
  scope: PayrollScope;

  /**
   * Qaysi to'lov guruhi yopilgan. `null` — guruh tanlanmagan eski yozuv
   * (hamma xodim bitta yopishda edi); shunday yozuvlar o'qilaveradi.
   */
  @Column({
    name: 'pay_group',
    type: 'enum',
    enum: PayGroup,
    nullable: true,
  })
  payGroup: PayGroup | null;

  @Column({
    type: 'enum',
    enum: PayrollStatus,
    default: PayrollStatus.FINALIZED,
  })
  status: PayrollStatus;

  @Column({
    name: 'total_amount',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
  })
  totalAmount: string;

  /** Nechta ish yozuvi to'landi. */
  @Column({ name: 'work_log_count', type: 'int', default: 0 })
  workLogCount: number;

  @Column({ name: 'created_by_id', type: 'uuid', nullable: true })
  createdById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User | null;

  /** Yaratilgan SALARY xarajati (P&L bilan bog'lash uchun). */
  @Column({ name: 'expense_id', type: 'uuid', nullable: true })
  expenseId: string | null;

  /** Bekor qilish auditi: yozuv va snapshot saqlanib qoladi. */
  @Column({ name: 'voided_at', type: 'timestamptz', nullable: true })
  voidedAt: Date | null;

  @Column({ name: 'voided_by_id', type: 'uuid', nullable: true })
  voidedById: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'voided_by_id' })
  voidedBy: User | null;

  @Column({ name: 'void_reason', type: 'text', nullable: true })
  voidReason: string | null;

  /**
   * Yopish paytidagi qayta yuvish jarimasi sozlamalari (snapshot).
   * Keyingi o‘zgarishlar yopilgan davr hisobini buzmasligi uchun.
   */
  @Column({
    name: 'rewash_penalty_mode',
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  rewashPenaltyMode: string | null;

  @Column({
    name: 'rewash_penalty_fixed',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  rewashPenaltyFixed: string | null;

  @Column({ name: 'rewash_free_quota', type: 'int', nullable: true })
  rewashFreeQuota: number | null;

  @Column({
    name: 'rewash_rate_threshold_percent',
    type: 'decimal',
    precision: 6,
    scale: 3,
    nullable: true,
  })
  rewashRateThresholdPercent: string | null;

  @OneToMany(() => PayrollEntry, (entry) => entry.payroll)
  entries: PayrollEntry[];
}
