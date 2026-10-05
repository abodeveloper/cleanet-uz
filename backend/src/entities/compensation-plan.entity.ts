import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';
import { PayoutRhythm } from '../common/enums';
import { PayModel } from './payroll-settings.entity';

/**
 * Asosiy maosh — HAMMADA KUNLIK stavka, farqi faqat QACHON yozilishida:
 * - `DAILY_FIXED` — har kalendar kuni (ish bo'lmasa ham): kassir, operator…
 * - `DAILY` — faqat ish qilingan kuni (sex, haydovchi; ixtiyoriy boshqalarda).
 *
 * `MONTHLY` (oklad) TANLANMAYDI (`role-pay.ts`) — u faqat tarif TARIXIDA
 * qoladi: o'tgan oylar o'z turi bilan hisoblanadi, ishlab topilgan pul
 * o'zgarmasin. Nega olib tashlangan: to'lov jadvali hammaga bitta
 * (hafta/oy) va oklad bilan hafta to'qnashardi — «Avgust oyligi + ish
 * haqi», avans qoidalari, oy uzunligi.
 */
export enum WageType {
  /** Eski oklad — faqat tarix uchun. */
  MONTHLY = 'monthly',
  DAILY = 'daily',
  /** Asosiy maosh yo‘q — faqat bajarilgan ish (stavka/foiz) hisoblanadi. */
  NONE = 'none',
  /** Kunlik stavka — har kalendar kuni yoziladi (tartib — bazadagi enum bilan bir xil). */
  DAILY_FIXED = 'daily_fixed',
}

/**
 * Xodimga biriktirilgan kompensatsiya rejasi.
 * Kompaniya `payroll_settings` — default shablon;
 * xodim rejasi — individual overr ide (stavka, min summa, jarima, bonus).
 */
@Entity('compensation_plans')
@Index(['companyId', 'workerId'], { unique: true })
export class CompensationPlan extends BaseTenantEntity {
  @Column({ name: 'worker_id', type: 'uuid' })
  workerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'worker_id' })
  worker: User;

  @Column({
    name: 'wage_type',
    type: 'enum',
    enum: WageType,
    // enumName ATAYLAB yo'q: nom avtomatik nom bilan bir xil, aniq yozilsa
    // TypeORM sync har safar tipni qayta yaratadi va compensation_base_rates
    // ham shu tipni ishlatgani uchun eski tipni o'chirish yiqiladi.
    default: WageType.DAILY_FIXED,
  })
  wageType: WageType;

  /** Oylik baza (oklad). users.monthly_salary bilan sync qilinadi. */
  @Column({
    name: 'base_monthly',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  baseMonthly: string;

  /** Kunlik stavka (wageType = daily). */
  @Column({
    name: 'daily_rate',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  dailyRate: string;

  /**
   * Pul QACHON beriladi — faqat ISTISNO uchun.
   * `null` = «Maosh turiga qarab» (default): kunlik — har kuni, oylik —
   * oyda bir marta, «faqat ish» — korxona sozlamasidan
   * (`resolvePayoutRhythm`). Hisob-kitobga tegmaydi: qoldiq baribir jonli.
   */
  @Column({
    name: 'payout_rhythm',
    type: 'enum',
    enum: PayoutRhythm,
    enumName: 'compensation_plans_payout_rhythm_enum',
    nullable: true,
  })
  payoutRhythm: PayoutRhythm | null;

  /**
   * true — o'zgaruvchi stavkalar kompaniya sozlamasidan olinadi.
   * false — quyidagi maydonlar ishlatiladi.
   */
  @Column({ name: 'inherit_rates', type: 'boolean', default: true })
  inheritRates: boolean;

  /**
   * false — faqat asosiy maosh (oylik/kunlik); ish bo‘yicha foiz/stavka
   * hisoblanmaydi. Kassir/admin uchun hamisha false samarasi (rol katalogi).
   * wageType=none bilan birga bo‘lmaydi (faqat ish = ish tariflari yoqilgan).
   */
  @Column({ name: 'work_rates_enabled', type: 'boolean', default: true })
  workRatesEnabled: boolean;

  /**
   * Ish bo'yicha haq «faqat asosiy maosh»ga o'tkazilgan PAYT. O'sha
   * paytgacha yopilgan buyurtmalardagi to'lanmagan ish haqi xodim
   * hisobiga ALOHIDA qator bo'lib yozilgan (`payroll_adjustments`),
   * shuning uchun u qayta hisoblanmaydi — aks holda tarif keyin qayta
   * yoqilsa o'sha ish ikki marta to'langan bo'lardi.
   */
  @Column({ name: 'work_settled_at', type: 'timestamptz', nullable: true })
  workSettledAt: Date | null;

  /** inherit_rates=false bo'lsa: per_unit | percent */
  @Column({
    name: 'pay_model',
    type: 'enum',
    enum: PayModel,
    enumName: 'compensation_plans_pay_model_enum',
    nullable: true,
  })
  payModel: PayModel | null;

  /**
   * inherit_rates=false va pay_model=per_unit: xizmat kesimidagi shaxsiy stavka.
   * Bo'sh/null — kompaniya (services.*) tarifidan.
   */
  @Column({
    name: 'service_rate_overrides',
    type: 'jsonb',
    nullable: true,
  })
  serviceRateOverrides: {
    serviceId: string;
    rate: number;
    /** Menejer: wash | pack. Yo‘q = eski yozuv (default tomon). */
    side?: 'wash' | 'pack' | 'on_site';
  }[] | null;

  // --- Yuvuvchi / qadoqlovchi (inherit_rates=false) ---
  // Birlik tariflari xizmatda: services.washer_rate / services.packager_rate.
  // Shaxsiy birlik: service_rate_overrides.
  @Column({
    name: 'percent',
    type: 'decimal',
    precision: 6,
    scale: 3,
    default: 0,
  })
  percent: string;

  // --- Haydovchi ---
  @Column({
    name: 'driver_pickup_percent',
    type: 'decimal',
    precision: 6,
    scale: 3,
    default: 0,
  })
  driverPickupPercent: string;

  @Column({
    name: 'driver_delivery_percent',
    type: 'decimal',
    precision: 6,
    scale: 3,
    default: 0,
  })
  driverDeliveryPercent: string;

  /**
   * Haydovchining SAFAR uchun qat'iy summasi (so'm/safar). Foizdan farqi:
   * buyurtma summasini kutmaydi — safar sodir bo'lgan payt (olib kelgan /
   * yetkazgan) hisobga tushadi va buyurtma keyin bekor qilinsa ham qoladi
   * (sex ishi bilan bir qoida). Foiz bilan birga ham ishlatilishi mumkin.
   */
  @Column({
    name: 'driver_pickup_fee',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  driverPickupFee: string;

  @Column({
    name: 'driver_delivery_fee',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  driverDeliveryFee: string;

  // --- Operator ---
  @Column({
    name: 'operator_commission_percent',
    type: 'decimal',
    precision: 6,
    scale: 3,
    default: 0,
  })
  operatorCommissionPercent: string;

  @Column({
    name: 'operator_per_order',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  operatorPerOrder: string;

  /** Buyurtma summasi shu qiymatdan kam bo'lsa — operator haqi 0. */
  @Column({
    name: 'operator_min_order_amount',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
  })
  operatorMinOrderAmount: string;

  /**
   * Qayta yuvish (RETURNED) uchun hard fixed jarima (so'm).
   * Har bir RETURNED ish yozuvi × ulush.
   */
  @Column({
    name: 'rewash_penalty_fixed',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  rewashPenaltyFixed: string;

  /**
   * Rahbar rejani saqlagan payt. `null` = reja tizim tomonidan yaratilgan
   * (yoki umuman yo'q) va hech kim tasdiqlamagan — bunday xodim ishga
   * qo'yilmaydi (`common/settings/company-readiness.ts`). «0 so'm» ham
   * saqlangan bo'lsa ongli qaror hisoblanadi.
   */
  @Column({ name: 'configured_at', type: 'timestamptz', nullable: true })
  configuredAt: Date | null;
}
