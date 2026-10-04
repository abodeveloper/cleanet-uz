import { Column, Entity, Index } from 'typeorm';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { PayoutRhythm } from '../common/enums';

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
/**
 * Qayta yuvish jarimasi qachon yoziladi.
 *
 * Hammasi qaytarish PAYTIDA hal qilinadi va ORQAGA o'zgarmaydi —
 * sanoq oynasi kalendar oyi. Shuning uchun `RATE_THRESHOLD` tanlanmaydi:
 * qaytarish foizi keyingi ishga qarab o'zgaradi, ya'ni allaqachon
 * yozilgan jarimani qaytarib olish kerak bo'lardi. Qiymat enumda TARIX
 * uchun qoladi (eski yopilgan davrlar) va yangi hisobda `PER_RETURN`
 * kabi o'qiladi; foiz esa endi hisobotdagi sifat KO'RSATKICHI.
 */
export enum RewashPenaltyMode {
  /** Har bir qaytarish uchun fixed summa (keyin split). */
  PER_RETURN = 'per_return',
  /** Oyning birinchi N ta qaytarishi bepul, keyingilariga fixed. */
  FREE_QUOTA = 'free_quota',
  /** @deprecated Tanlanmaydi — faqat eski yozuvlarni o'qish uchun. */
  RATE_THRESHOLD = 'rate_threshold',
  /** Oyda kamida N ta qaytarish bo'lsa — xodimga BIR MARTA. */
  FLAT_IF_ANY = 'flat_if_any',
}

/** Sozlamada tanlash mumkin bo'lgan rejimlar (eskisi chiqarilgan). */
export const SELECTABLE_REWASH_MODES: RewashPenaltyMode[] = [
  RewashPenaltyMode.PER_RETURN,
  RewashPenaltyMode.FREE_QUOTA,
  RewashPenaltyMode.FLAT_IF_ANY,
];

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

  @Column({
    name: 'operator_min_order_amount',
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
  })
  operatorMinOrderAmount: string;

  // --- To'lov jadvali (kim qachon oladi — ritm XODIMDA) ---
  //
  // Ritm maosh turidan (`resolvePayoutRhythm`), KUN esa korxonada: bir
  // sexda odatda bitta to'lov kuni bo'ladi.

  /** Haftalik ritm uchun: 1 = dushanba … 7 = yakshanba. */
  @Column({ name: 'payout_weekday', type: 'int', default: 1 })
  payoutWeekday: number;

  /** Oylik ritm uchun: oyning kuni (qisqa oyda oxirgi kunga qisiladi). */
  @Column({ name: 'payout_day', type: 'int', default: 5 })
  payoutDay: number;

  /**
   * ISH BO'YICHA HAQ (yuvish, qadoqlash, haydovchi %, operator
   * komissiyasi) qachon beriladi — HAMMA xodim uchun bitta jadval,
   * maosh turidan qat'i nazar (`payoutComponents`). Asosiy maosh o'z
   * turiga qarab alohida: kunlik — istalgan kuni, oylik — oyda bir marta.
   * Default — HAFTADA BIR MARTA (`payout_weekday`, dushanba).
   *
   * Ustun nomi tarixiy (`work_only_…`): ilgari bu faqat «faqat ish»
   * xodimlarga taalluqli edi va oylik + ish xodimning ish haqi oy oxirini
   * kutardi. Ma'no kengaygan, ma'lumot o'zgarmagan — migratsiya shart emas.
   */
  @Column({
    name: 'work_only_payout_rhythm',
    type: 'enum',
    enum: PayoutRhythm,
    enumName: 'payroll_settings_work_only_payout_rhythm_enum',
    default: PayoutRhythm.WEEKLY,
  })
  workPayoutRhythm: PayoutRhythm;

  /** Qayta yuvish jarimasi usuli (kompaniya bo'yicha). */
  @Column({
    name: 'rewash_penalty_mode',
    type: 'enum',
    enum: RewashPenaltyMode,
    enumName: 'payroll_settings_rewash_penalty_mode_enum',
    // Odatiy — «Limit + jarima» (`DEFAULT_REWASH_MODE`). Entity enum'ni shu
    // faylda e'lon qiladi, shuning uchun qiymat to'g'ridan-to'g'ri yozilgan.
    default: RewashPenaltyMode.FREE_QUOTA,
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
  @Column({ name: 'rewash_free_quota', type: 'int', default: 3 })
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
