import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';

/** Ish haqi hisoblash modeli. */
export enum PayModel {
  /** Birlik narxi: m² yoki dona bo'yicha belgilangan stavka. */
  PER_UNIT = 'per_unit',
  /** Buyum narxining foizi. */
  PERCENT = 'percent',
}

/**
 * Qayta yuvish jarimasi usuli (kompaniya bo'yicha).
 * Jarima faqat yuvuvchi/qadoqlovchiga; bitta hodisa summasi rollar o'rtasida
 * split foiziga qarab bo'linadi (ikki marta to'liq kesilmaydi).
 */
export enum RewashPenaltyMode {
  /** Har bir qayta yuvish hodisasi uchun fixed summa (keyin split). */
  PER_RETURN = 'per_return',
  /** Birinchi N ta hodisa bepul, keyingilariga fixed (keyin split). */
  FREE_QUOTA = 'free_quota',
  /** Qayta yuvish foizi chegaradan oshsa — hodisa uchun fixed (keyin split). */
  RATE_THRESHOLD = 'rate_threshold',
  /** Davrda kamida N ta RETURNED bo'lsa — xodimga bir marta (rol ulushi × summa). N = rewashFreeQuota (default 1). */
  FLAT_IF_ANY = 'flat_if_any',
}

/**
 * Kompaniyaga bitta ish haqi sozlamasi. Ishchi haqi shu stavkalar bo'yicha,
 * lekin payroll YOPILGANDA snapshot qilinadi (keyin o'zgarsa, o'tgan oylik buzilmaydi).
 */
@Entity('payroll_settings')
@Index(['companyId'], { unique: true })
export class PayrollSettings extends BaseTenantEntity {
  @Column({
    name: 'pay_model',
    type: 'enum',
    enum: PayModel,
    default: PayModel.PER_UNIT,
  })
  payModel: PayModel;

  // Birlik narxi (per_unit) modelidagi tariflar xizmatning o'zida saqlanadi:
  // services.washer_rate / services.packager_rate (so'm/m², so'm/dona, so'm/kg).

  // --- Foiz (percent) modeli: buyum narxining % ---
  @Column({
    name: 'washer_percent',
    type: 'decimal',
    precision: 6,
    scale: 3,
    default: 0,
  })
  washerPercent: string;

  @Column({
    name: 'packager_percent',
    type: 'decimal',
    precision: 6,
    scale: 3,
    default: 0,
  })
  packagerPercent: string;

  @Column({
    name: 'on_site_washer_percent',
    type: 'decimal',
    precision: 6,
    scale: 3,
    default: 0,
  })
  onSiteWasherPercent: string;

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

  @Column({
    name: 'operator_min_order_amount',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
  })
  operatorMinOrderAmount: string;

  /** Qayta yuvish jarimasi usuli (kompaniya bo'yicha). */
  @Column({
    name: 'rewash_penalty_mode',
    type: 'enum',
    enum: RewashPenaltyMode,
    enumName: 'payroll_settings_rewash_penalty_mode_enum',
    default: RewashPenaltyMode.PER_RETURN,
  })
  rewashPenaltyMode: RewashPenaltyMode;

  /** Avtomatik qayta yuvish jarimasi yoqilganmi. */
  @Column({
    name: 'rewash_penalty_enabled',
    type: 'boolean',
    default: false,
  })
  rewashPenaltyEnabled: boolean;

  /** Jarima summasi (so'm). */
  @Column({
    name: 'rewash_penalty_fixed',
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
  })
  rewashPenaltyFixed: string;

  /** free_quota: birinchi N ta bepul. flat_if_any: kamida N ta bo‘lsa bir marta jarima. */
  @Column({ name: 'rewash_free_quota', type: 'int', default: 0 })
  rewashFreeQuota: number;

  /** rate_threshold: foiz chegarasi (masalan 5 = 100 tadan 5+). */
  @Column({
    name: 'rewash_rate_threshold_percent',
    type: 'decimal',
    precision: 6,
    scale: 3,
    default: 0,
  })
  rewashRateThresholdPercent: string;

  /**
   * Sexda topilgan qayta yuvish (qadoqlovchi/yuvuvchi qaytargan):
   * yuvuvchi ulushi %. Qadoqlovchi = 100 − shu qiymat.
   */
  @Column({
    name: 'rewash_split_internal_washer_percent',
    type: 'decimal',
    precision: 6,
    scale: 3,
    default: 100,
  })
  rewashSplitInternalWasherPercent: string;

  /**
   * Mijozdan / haydovchi qaytargan qayta yuvish:
   * yuvuvchi ulushi %. Qadoqlovchi = 100 − shu qiymat.
   */
  @Column({
    name: 'rewash_split_client_washer_percent',
    type: 'decimal',
    precision: 6,
    scale: 3,
    default: 60,
  })
  rewashSplitClientWasherPercent: string;
}
