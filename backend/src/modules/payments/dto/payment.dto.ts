import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { PaymentMethod, WaiverType } from '../../../common/enums';

/**
 * Bitta "tender" qatori — to'lovning bitta usul bilan berilgan qismi.
 * Aralash to'lovda (masalan 20k naqd + 30k click) bir nechta qator bo'ladi.
 * Har bir qator alohida `Payment` yozuviga aylanadi.
 */
export class TenderLineDto {
  @ApiProperty({ enum: PaymentMethod })
  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  @ApiProperty()
  @IsNumber()
  @Min(0.01)
  amount: number;

  // Chek (kvitansiya) rasmi — click/terminal uchun ixtiyoriy
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  receiptUrl?: string;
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
  amount: number;

  @ApiProperty({ enum: PaymentMethod })
  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;
}

export class CollectPaymentDto extends WaiverFieldsDto {
  // To'lov usullari bo'yicha taqsimlangan qatorlar (aralash to'lovni qo'llab-quvvatlaydi).
  // Bo'sh massiv = to'lovsiz yopish (qolgan summa qarzga yoziladi).
  @ApiProperty({ type: [TenderLineDto] })
  @IsArray()
  @ArrayMaxSize(3)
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
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => TenderLineDto)
  lines: TenderLineDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  debtDueAt?: string;
}

export class CollectAdvanceDto {
  // Avans summasi (istalgan miqdor). Buyurtma yopilmaydi.
  @ApiProperty()
  @IsNumber()
  @Min(0.01)
  amount: number;

  @ApiProperty({ enum: PaymentMethod })
  @IsEnum(PaymentMethod)
  paymentMethod: PaymentMethod;

  // Chek (kvitansiya) rasmi — click/terminal uchun ixtiyoriy
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  receiptUrl?: string;
}

export class ConfirmDriverHandoverDto {
  @ApiProperty()
  @IsUUID()
  driverId: string;
}

/**
 * Bitta to'lovni kassada qabul qilish.
 * `amount` — faqat naqd uchun qisman qabul (ixtiyoriy). Berilmasa — to'liq.
 * Click/terminal har doim to'liq tasdiqlanadi.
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
  amount?: number;
}

export class RepayDebtDto extends WaiverFieldsDto {
  // 0 bo'lishi mumkin (agar faqat kechish qilinsa)
  @ApiProperty()
  @IsNumber()
  @Min(0)
  amount: number;

  /** To‘lov bo‘lsa majburiy; faqat kechishda ixtiyoriy. */
  @ApiPropertyOptional({ enum: PaymentMethod })
  @ValidateIf((o: RepayDebtDto) => Number(o.amount) > 0)
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;
}
