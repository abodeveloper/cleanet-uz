import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { User } from './user.entity';
import { PayoutRhythm } from '../common/enums';
import { PayModel } from './payroll-settings.entity';

/** Baza maosh turi: oylik (proporsional), kunlik yoki yo‘q (faqat ish haqi). */
export enum WageType {
  MONTHLY = 'monthly',
  DAILY = 'daily',
  /** Asosiy maosh yo‘q — faqat bajarilgan ish (stavka/foiz) hisoblanadi. */
  NONE = 'none',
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
    enumName: 'compensation_plans_wage_type_enum',
    default: WageType.MONTHLY,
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
}
