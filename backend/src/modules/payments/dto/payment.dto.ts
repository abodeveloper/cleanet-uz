import { MAX_MONEY_AMOUNT, MAX_MONEY_MESSAGE } from '../../../common/constants/money';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
  IsBoolean,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { MANUAL_PAYMENT_METHODS, PaymentMethod, WaiverType } from '../../../common/enums';
import { HandoverDisputeReason } from '../../../common/settings/handover-dispute';
import { IsUploadPath } from '../../../common/decorators/is-upload-path.decorator';

/**
 * Bitta "tender" qatori — to'lovning bitta usul bilan berilgan qismi.
 * Aralash to'lovda (masalan 20k naqd + 30k click) bir nechta qator bo'ladi.
 * Har bir qator alohida `Payment` yozuviga aylanadi.
 */
export class TenderLineDto {
  @ApiProperty({ enum: [...MANUAL_PAYMENT_METHODS] })
  @IsIn(MANUAL_PAYMENT_METHODS)
  paymentMethod: PaymentMethod;

  @ApiProperty()
  @IsNumber()
  @Min(0.01)
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  amount: number;

  /** Click — chek rasmi majburiy; naqd uchun saqlanmaydi. */
  @ApiPropertyOptional()
  @ValidateIf(
    (o: TenderLineDto) =>
      o.paymentMethod !== PaymentMethod.CASH || !!o.receiptUrl,
  )
  @IsUploadPath()
  @IsNotEmpty({ message: 'Click to\'lovi uchun chek majburiy' })
  @MaxLength(500)
  receiptUrl?: string;

  /**
   * Kartaga o'tkazmada — mijoz QAYSI kartaga o'tkazdi. Naqdda e'tiborsiz.
   * Bo'sh — eski mijoz yoki korxonada karta yo'q: umumiy «Click».
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4', { message: 'Karta noto‘g‘ri' })
  placeId?: string;
}

/**
 * To'lovni qaytarish (refund). Summa berilmasa — to'liq qaytariladi.
 * Qisman qaytarish faqat COMPLETED (kassa tasdiqlagan) to'lov uchun.
 */
export class RefundPaymentDto {
  @ApiPropertyOptional({
    description: 'Qaytariladigan summa (bo\'sh — to\'liq)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: "Summa raqam bo'lishi kerak" })
  @Min(0.01)
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  amount?: number;

  @ApiProperty({ description: 'Qaytarish sababi' })
  @IsString()
  @MaxLength(500)
  reason: string;
}

/**
 * "Kechib yuborish" (write-off) maydonlari — to'lov qabul qilinadigan barcha
 * nuqtalarda ixtiyoriy ravishda qoldiqning bir qismini kechish uchun.
 */
export class WaiverFieldsDto {
  // Kechiladigan summa (0 = kechilmaydi)
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  waiveAmount?: number;

  /** Kechish turi — summa > 0 bo‘lsa (qarz to‘lashda) majburiy. */
  @ApiPropertyOptional({ enum: WaiverType })
  @IsOptional()
  @IsEnum(WaiverType)
  waiveType?: WaiverType;

  // Kechish izohi — `other` turida yoki korxona chegarasidan katta summada
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  waiveReason?: string;
}

export class CreatePaymentDto {
  @ApiProperty()
  @IsUUID()
  orderId: string;

  @ApiProperty()
  @IsNumber()
  @Min(0.01)
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  amount: number;

  @ApiProperty({ enum: [...MANUAL_PAYMENT_METHODS] })
  @IsIn(MANUAL_PAYMENT_METHODS)
  paymentMethod: PaymentMethod;
}

export class CollectPaymentDto extends WaiverFieldsDto {
  // To'lov usullari bo'yicha taqsimlangan qatorlar (aralash to'lovni qo'llab-quvvatlaydi).
  // Bo'sh massiv = to'lovsiz yopish (qolgan summa qarzga yoziladi).
  @ApiProperty({ type: [TenderLineDto] })
  @IsArray()
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => TenderLineDto)
  lines: TenderLineDto[];

  // Qarz qolsa — qaytarish va'da sanasi (ixtiyoriy)
  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  debtDueAt?: string;
}

export class CompleteOrderDto extends WaiverFieldsDto {
  // To'lov usullari bo'yicha taqsimlangan qatorlar (aralash to'lovni qo'llab-quvvatlaydi).
  // Bo'sh massiv = to'liq qarzga yopish.
  @ApiProperty({ type: [TenderLineDto] })
  @IsArray()
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => TenderLineDto)
  lines: TenderLineDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  debtDueAt?: string;
}

/**
 * Avans — yetkazishdagi kabi aralash tender (`lines`) yoki eski bitta
 * `amount`+`paymentMethod` (tahrir / eski mijoz). Buyurtma yopilmaydi.
 */
export class CollectAdvanceDto {
  @ApiPropertyOptional({ type: [TenderLineDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => TenderLineDto)
  lines?: TenderLineDto[];

  @ApiPropertyOptional()
  @ValidateIf((o: CollectAdvanceDto) => !(o.lines && o.lines.length > 0))
  @IsNumber()
  @Min(0.01)
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  amount?: number;

  @ApiPropertyOptional({ enum: [...MANUAL_PAYMENT_METHODS] })
  @ValidateIf((o: CollectAdvanceDto) => !(o.lines && o.lines.length > 0))
  @IsIn(MANUAL_PAYMENT_METHODS)
  paymentMethod?: PaymentMethod;

  /** Bitta usul rejimida — Click uchun chek majburiy. */
  @ApiPropertyOptional()
  @ValidateIf(
    (o: CollectAdvanceDto) =>
      !!o.receiptUrl ||
      (!(o.lines && o.lines.length > 0) &&
        o.paymentMethod !== PaymentMethod.CASH),
  )
  @IsUploadPath()
  @IsNotEmpty({ message: 'Click to\'lovi uchun chek majburiy' })
  @MaxLength(500)
  receiptUrl?: string;

  /** Kartaga o'tkazmada — qaysi karta (bitta usulli yo'l: tahrirlash). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4', { message: 'Karta noto‘g‘ri' })
  placeId?: string | null;
}

export class ConfirmDriverHandoverDto {
  @ApiProperty()
  @IsUUID()
  driverId: string;

  @ApiPropertyOptional({
    description: 'Kassir ekranda ko‘rgan to‘lovlar (bo‘sh — hammasi)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  paymentIds?: string[];

  @ApiPropertyOptional({
    description: 'Ekrandagi jami: boshqacha bo‘lsa qabul qilinmaydi',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  expectedTotal?: number;
}

/** «Topshirdim»: xodim ekranda ko‘rgan naqd jami. */
export class HandOverCashDto {
  @ApiProperty()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  amount: number;
}

/** Kassir kam qabul qilgan pulga xodim javobi. */
export class AnswerHandoverShortDto {
  @ApiProperty({ enum: ['agreed', 'disputed'] })
  @IsIn(['agreed', 'disputed'])
  answer: 'agreed' | 'disputed';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

/** Rahbar qarori: qolgan pul kimda. */
export class DecideHandoverShortDto {
  @ApiProperty({ enum: ['cashier', 'worker'] })
  @IsIn(['cashier', 'worker'])
  holder: 'cashier' | 'worker';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

/**
 * Bitta to'lovni kassada qabul qilish.
 * `amount` — faqat naqd uchun qisman qabul (ixtiyoriy). Berilmasa — to'liq.
 * Click to'liq tasdiq — `confirm-handover`; farq/rad — `resolve-digital-handover`.
 */
export class ConfirmHandoverDto {
  @ApiPropertyOptional({
    description:
      "Qabul qilinayotgan summa (faqat naqd). To'liq summadan kam bo'lsa — qoldiq haydovchida PENDING qoladi.",
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  amount?: number;

  @ApiPropertyOptional({
    description: 'Qisman qabulda MAJBURIY: nega kam qabul qilindi (qoldiq xodimda qoladi).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

/**
 * Click: tasdiqlangan summa + farq sababi.
 * verifiedAmount = 0 → to‘liq rad; claimed dan kam → qisman.
 */
export class ResolveDigitalHandoverDto {
  @ApiProperty({
    description:
      'Chek/kabinet bo‘yicha tasdiqlangan summa (0 = to‘liq rad).',
  })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  verifiedAmount: number;

  @ApiPropertyOptional({
    enum: HandoverDisputeReason,
    description: 'Farq bo‘lsa majburiy',
  })
  @IsOptional()
  @IsEnum(HandoverDisputeReason)
  reason?: HandoverDisputeReason;

  @ApiPropertyOptional({ description: 'Farq/rad izohi (farqda majburiy)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class RepayDebtDto extends WaiverFieldsDto {
  /** Eski API — bitta usul. `lines` bo‘lsa e'tiborsiz qolinadi. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(MAX_MONEY_AMOUNT, { message: MAX_MONEY_MESSAGE })
  amount?: number;

  @ApiPropertyOptional({ enum: [...MANUAL_PAYMENT_METHODS] })
  @ValidateIf(
    (o: RepayDebtDto) =>
      !(o.lines && o.lines.length > 0) && Number(o.amount) > 0,
  )
  @IsIn(MANUAL_PAYMENT_METHODS)
  paymentMethod?: PaymentMethod;

  /** Naqd + Click kabi aralash to'lov. */
  @ApiPropertyOptional({ type: [TenderLineDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => TenderLineDto)
  lines?: TenderLineDto[];
}

/** Click Prepare bor, Complete yo‘q — qo‘lda yoki Merchant API bilan yakunlash. */
export class ReconcileClickPaymentDto {
  @ApiPropertyOptional({
    enum: ['auto', 'confirm', 'reject'],
    description:
      'auto — Click’dan so‘raydi; confirm/reject — kabinetga qarab qo‘lda',
  })
  @IsOptional()
  @IsIn(['auto', 'confirm', 'reject'])
  action?: 'auto' | 'confirm' | 'reject';
}
