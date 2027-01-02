import { MAX_MONEY_AMOUNT, MAX_MONEY_MESSAGE } from '../../../common/constants/money';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsISO8601,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  IsUUID,
  MinLength,
  Min,
  Max,
  ValidateIf,
  ValidateNested,
  Matches,
} from 'class-validator';
import { RATE_EFFECTIVE_PATTERN } from '../rate-change/rate-change-rules';
import {
  PayoutRhythm,
  PayrollPaymentType,
  SELECTABLE_PAYOUT_RHYTHMS,
  StaffPenaltyType,
} from '../../../common/enums';
import {
  RewashPenaltyMode,
  SELECTABLE_REWASH_MODES,
} from '../../../entities/payroll-settings.entity';
import { WageType } from '../../../entities/compensation-plan.entity';
import { PayGroup } from '../../../entities/payroll.entity';
import { PayrollAdjustmentType } from '../../../entities/payroll-adjustment.entity';

/**
 * Sex ishi (yuvish/qadoqlash/joyida yuvish) — FAQAT birlik tarifi
 * (xizmatdagi `washer_rate` va h.k.). «Narx ulushi» (foiz) modeli olib
 * tashlangan: `payModel` va `*Percent` maydonlari endi qabul qilinmaydi.
 */
export class UpdatePayrollSettingsDto {
  @ApiPropertyOptional({
    description: 'Haydovchi: olib kelish (pickup) foizi (%)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  driverPickupPercent?: number;

  @ApiPropertyOptional({
    description: 'Haydovchi: yetkazish (delivery) foizi (%)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  driverDeliveryPercent?: number;

  @ApiPropertyOptional({
    description: "Haydovchi: har olib kelish safari uchun qat'iy summa (so'm)",
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  driverPickupFee?: number;

  @ApiPropertyOptional({
    description: "Haydovchi: har yetkazish safari uchun qat'iy summa (so'm)",
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  driverDeliveryFee?: number;

  @ApiPropertyOptional({
    description: 'Operator: buyurtma summasidan komissiya (%)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  operatorCommissionPercent?: number;

  @ApiPropertyOptional({
    description: "Operator: har buyurtma uchun bonus (so'm)",
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  operatorPerOrder?: number;

  @ApiPropertyOptional({
    description: "Operator: minimal buyurtma summasi (kam bo'lsa haq 0)",
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  operatorMinOrderAmount?: number;

  // To'lov jadvali: ritm XODIMDA (`compensation_plans.payout_rhythm`),
  // kun esa korxonada — bir sexda odatda bitta to'lov kuni bo'ladi.
  @ApiPropertyOptional({
    description: 'Haftalik ritm kuni: 1 = dushanba … 7 = yakshanba',
    minimum: 1,
    maximum: 7,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(7)
  payoutWeekday?: number;

  @ApiPropertyOptional({
    description: 'Oylik ritm kuni (qisqa oyda oxirgi kunga qisiladi)',
    minimum: 1,
    maximum: 31,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(31)
  payoutDay?: number;

  @ApiPropertyOptional({
    enum: SELECTABLE_PAYOUT_RHYTHMS,
    description:
      "Ish bo'yicha haq qachon beriladi — hamma xodim uchun (asosiy maosh o'z turiga qarab)",
  })
  @IsOptional()
  @IsIn(SELECTABLE_PAYOUT_RHYTHMS)
  workPayoutRhythm?: PayoutRhythm;

  @ApiPropertyOptional({
    description: 'Qayta yuvish jarimasi usuli (kompaniya)',
    enum: SELECTABLE_REWASH_MODES,
  })
  @IsOptional()
  // Eski `rate_threshold` SAQLANGAN yozuvlarda uchraydi, lekin yangisini
  // tanlab bo'lmaydi: u orqaga o'zgaradigan yagona qoida edi.
  @IsIn(SELECTABLE_REWASH_MODES)
  rewashPenaltyMode?: RewashPenaltyMode;

  @ApiPropertyOptional({
    description: 'Avtomatik qayta yuvish jarimasi yoqilganmi',
  })
  @IsOptional()
  @IsBoolean()
  rewashPenaltyEnabled?: boolean;

  @ApiPropertyOptional({
    description: "Qayta yuvish jarimasi summasi (so'm)",
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  rewashPenaltyFixed?: number;

  @ApiPropertyOptional({
    description:
      'free_quota: birinchi N ta bepul; flat_if_any: kamida N ta bo‘lsa bir marta jarima',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  rewashFreeQuota?: number;

  /** @deprecated Jarima qoidasi emas — hisobotdagi ko'rsatkich. */
  @ApiPropertyOptional({
    description:
      'Eskirgan: qaytarish foizi chegarasi (jarimaga ta’sir qilmaydi)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  rewashRateThresholdPercent?: number;

  @ApiPropertyOptional({
    description:
      'Tsexda topilgan qayta yuvishda yuvuvchi ulushi % (qadoqlovchi = 100 − bu)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  rewashSplitInternalWasherPercent?: number;

  @ApiPropertyOptional({
    description:
      'Mijozdan qaytgan qayta yuvishda yuvuvchi ulushi % (qadoqlovchi = 100 − bu)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  rewashSplitClientWasherPercent?: number;

  /**
   * Ish tarifi QACHONDAN amal qiladi: `now` | `tomorrow` | `YYYY-MM-DD`.
   * Berilmasa — ertadan (`resolveRateEffective`).
   */
  @ApiPropertyOptional({
    description: 'Ish tarifi qachondan: now | tomorrow | YYYY-MM-DD',
  })
  @IsOptional()
  @IsString()
  @Matches(RATE_EFFECTIVE_PATTERN)
  rateEffectiveFrom?: string;
}

/** Bitta xizmatning ishchi tarifi (birligi xizmatning unitType'idan olinadi). */
export class ServiceWorkerRateDto {
  @ApiProperty()
  @IsUUID()
  serviceId: string;

  @ApiProperty({ description: 'Yuvuvchiga shu xizmat uchun haq' })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  washerRate: number;

  @ApiProperty({ description: 'Qadoqlovchiga shu xizmat uchun haq' })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  packagerRate: number;

  @ApiPropertyOptional({
    description:
      'Joyida yuvuvchiga shu xizmat uchun haq (0 bo‘lsa washerRate fallback)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  onSiteWasherRate?: number;
}

/** Ko'p xizmat tarifini bir marta saqlash. */
export class UpdateServiceRatesDto {
  @ApiProperty({ type: [ServiceWorkerRateDto] })
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ServiceWorkerRateDto)
  rates: ServiceWorkerRateDto[];

  /**
   * Ish tarifi QACHONDAN amal qiladi: `now` | `tomorrow` | `YYYY-MM-DD`.
   * Berilmasa — ertadan (`resolveRateEffective`).
   */
  @ApiPropertyOptional({
    description: 'Ish tarifi qachondan: now | tomorrow | YYYY-MM-DD',
  })
  @IsOptional()
  @IsString()
  @Matches(RATE_EFFECTIVE_PATTERN)
  rateEffectiveFrom?: string;
}

/** Xodimning bitta xizmat uchun shaxsiy birlik stavkasi. */
export class WorkerServiceRateOverrideDto {
  @ApiProperty()
  @IsUUID()
  serviceId: string;

  @ApiProperty({ description: "Shu xodim uchun stavka (so'm / birlik)" })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  rate: number;

  @ApiPropertyOptional({
    enum: ['wash', 'pack', 'on_site'],
    description: 'Menejer: wash/pack. Yo‘q = rol default tomoni',
  })
  @IsOptional()
  @IsIn(['wash', 'pack', 'on_site'])
  side?: 'wash' | 'pack' | 'on_site';
}

export class UpdateCompensationPlanDto {
  @ApiPropertyOptional({ enum: WageType })
  @IsOptional()
  @IsEnum(WageType)
  wageType?: WageType;

  @ApiPropertyOptional({ description: 'Oylik baza (oklad)' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  baseMonthly?: number;

  @ApiPropertyOptional({ description: 'Kunlik stavka' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  dailyRate?: number;

  @ApiPropertyOptional({
    description: "true — o'zgaruvchi stavkalar kompaniya sozlamasidan",
  })
  @IsOptional()
  @IsBoolean()
  inheritRates?: boolean;

  @ApiPropertyOptional({
    description:
      'false — faqat asosiy maosh; ish bo‘yicha foiz/stavka hisoblanmaydi',
  })
  @IsOptional()
  @IsBoolean()
  workRatesEnabled?: boolean;

  @ApiPropertyOptional({
    type: [WorkerServiceRateOverrideDto],
    description: 'inheritRates=false: xizmat bo‘yicha shaxsiy stavkalar',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => WorkerServiceRateOverrideDto)
  serviceRateOverrides?: WorkerServiceRateOverrideDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  driverPickupPercent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  driverDeliveryPercent?: number;

  @ApiPropertyOptional({
    description: "Haydovchi: har olib kelish safari uchun qat'iy summa (so'm)",
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  driverPickupFee?: number;

  @ApiPropertyOptional({
    description: "Haydovchi: har yetkazish safari uchun qat'iy summa (so'm)",
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  driverDeliveryFee?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  operatorCommissionPercent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  operatorPerOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  operatorMinOrderAmount?: number;

  /**
   * Asosiy haq (oklad/kunlik) QAYSI KUNDAN amal qilsin — `YYYY-MM-DD`.
   *
   * Berilmasa: bugundan. Sanani ADMIN tanlaydi, chunki oshirish ko'pincha
   * kelishilgan sanadan kuchga kiradi, tugma bosilgan kundan emas. Shu sana
   * tufayli davr o'rtasida o'zgargan tarif o'sha kungacha bo'lgan kunlarni
   * ESKI tarifda qoldiradi.
   */
  @ApiPropertyOptional({
    description: 'Asosiy haq qaysi kundan amal qiladi (YYYY-MM-DD)',
  })
  @IsOptional()
  @IsISO8601()
  baseEffectiveFrom?: string;

  @ApiPropertyOptional({ description: "Tarif o'zgarishi izohi" })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  baseRateNote?: string;

  /**
   * Ish tarifi QACHONDAN amal qiladi: `now` | `tomorrow` | `YYYY-MM-DD`.
   * Berilmasa — ertadan (`resolveRateEffective`).
   */
  @ApiPropertyOptional({
    description: 'Ish tarifi qachondan: now | tomorrow | YYYY-MM-DD',
  })
  @IsOptional()
  @IsString()
  @Matches(RATE_EFFECTIVE_PATTERN)
  rateEffectiveFrom?: string;
}

/** Mukofot/jarimani bekor qilish (storno) — sabab majburiy. */
export class CancelPayrollAdjustmentDto {
  @ApiProperty({ example: 'Xato yozilgan — boshqa xodimga tegishli edi' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class RecordPayrollAdjustmentDto {
  @ApiProperty()
  @IsUUID()
  workerId: string;

  @ApiProperty({ enum: PayrollAdjustmentType })
  @IsEnum(PayrollAdjustmentType)
  type: PayrollAdjustmentType;

  @ApiProperty({ description: "Summa (so'm)" })
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  amount: number;

  @ApiPropertyOptional({ description: 'Sabab / izoh' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  note?: string;

  @ApiPropertyOptional({ description: 'Sana (ISO)' })
  @IsOptional()
  @IsISO8601()
  recordedAt?: string;

  @ApiPropertyOptional({
    description:
      "true (default bonus uchun) — naqd berilgan deb hisoblanadi, to'lov ham yoziladi",
  })
  @IsOptional()
  @IsBoolean()
  paidInCash?: boolean;

  @ApiPropertyOptional({
    enum: StaffPenaltyType,
    description: 'Jarima turi (type=penalty bo‘lsa majburiy)',
  })
  @ValidateIf((o) => o.type === PayrollAdjustmentType.PENALTY)
  @IsEnum(StaffPenaltyType)
  penaltyType?: StaffPenaltyType;

  @ApiPropertyOptional({
    description:
      'Qaysi buyum uchun (masalan yo‘qolgan gilam). Yo‘qotish hisobotida ' +
      'tovon bilan yonma-yon ko‘rsatiladi.',
  })
  @IsOptional()
  @IsUUID()
  orderItemId?: string;

  @ApiPropertyOptional({
    description:
      'Qaysi kun yopishdagi kamomad uchun (faqat jarima). Yopishlar ' +
      'tarixida «undirilgan» summa shu bog‘lanishdan hisoblanadi.',
  })
  @IsOptional()
  @IsUUID()
  cashCloseId?: string;
}

export class RecordEmployeePaymentDto {
  @ApiProperty()
  @IsUUID()
  workerId: string;

  @ApiProperty({ description: 'Berilgan summa' })
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  amount: number;

  @ApiProperty({ enum: PayrollPaymentType })
  @IsEnum(PayrollPaymentType)
  type: PayrollPaymentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional({ description: "To'lov sanasi (ISO)" })
  @IsOptional()
  @IsISO8601()
  paidAt?: string;

  @ApiPropertyOptional({
    description: 'Pul qayerdan berildi (kassa, karta, bank). Bo‘sh — o‘z kassangizdan naqd.',
  })
  @IsOptional()
  @IsUUID('4', { message: 'Pul joyi noto‘g‘ri' })
  sourcePlaceId?: string;

  @ApiPropertyOptional({
    description:
      '«Yopilgan kunni tuzatish»: shu yopilgan kunda berilib, yozilmay qolgan pul. ' +
      'Naqdga tegmaydi — o‘sha kunning kamomadini izohlaydi.',
  })
  @IsOptional()
  @IsUUID('4', { message: 'Yopilgan kun noto‘g‘ri' })
  cashCloseId?: string;
}

export class RejectSelfPayoutDto {
  @ApiProperty({ description: 'Rad etish sababi — so‘ragan odamga boradi' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2, { message: 'Rad etish sababini yozing' })
  @MaxLength(500)
  reason: string;
}

/** Xodim javobi: yozilgan pulni oldimi. */
export class AnswerPayReceiptDto {
  @ApiProperty({ enum: ['received', 'not_received'] })
  @IsIn(['received', 'not_received'])
  answer: 'received' | 'not_received';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

/** Rahbar qarori: pul xodimga berilganmi. */
export class DecidePayReceiptDto {
  @ApiProperty({ enum: ['given', 'not_given'] })
  @IsIn(['given', 'not_given'])
  decision: 'given' | 'not_given';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class UpdateEmployeePaymentDto {
  @ApiPropertyOptional({ description: 'Berilgan summa' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  amount?: number;

  @ApiPropertyOptional({ enum: PayrollPaymentType })
  @IsOptional()
  @IsEnum(PayrollPaymentType)
  type?: PayrollPaymentType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;

  @ApiPropertyOptional({ description: "To'lov sanasi (ISO)" })
  @IsOptional()
  @IsISO8601()
  paidAt?: string;

  @ApiPropertyOptional({
    description: 'Pul qayerdan berildi (kassa, karta, bank). Bo‘sh — o‘z kassangizdan naqd.',
  })
  @IsOptional()
  @IsUUID('4', { message: 'Pul joyi noto‘g‘ri' })
  sourcePlaceId?: string;
}

export class PayrollPeriodQueryDto {
  @ApiProperty({ description: 'Davr boshi (ISO)' })
  @IsISO8601()
  from: string;

  @ApiProperty({ description: 'Davr oxiri (ISO)' })
  @IsISO8601()
  to: string;

  /** Berilsa — faqat shu xodim (yakka yopish / preview). */
  @ApiPropertyOptional({ description: 'Yakka xodim ID' })
  @IsOptional()
  @IsUUID()
  workerId?: string;

  /**
   * To'lov guruhi: `monthly` — oklad oladiganlar (faqat to'liq oy),
   * `work` — kunlik va «faqat ish». Berilmasa hamma xodim (eski mijoz).
   */
  @ApiPropertyOptional({ enum: PayGroup, description: "To'lov guruhi" })
  @IsOptional()
  @IsEnum(PayGroup)
  payGroup?: PayGroup;

  /**
   * true (default) — davrdagi barcha haq (yopilgani ham).
   * false — faqat hali yopilmagan (yopish preview bilan bir xil).
   */
  @ApiPropertyOptional({ description: "Yopilgan ishlarni ham qo'shish" })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value === 'boolean') return value;
    return value === true || value === 'true' || value === '1';
  })
  @IsBoolean()
  includePaid?: boolean;
}
