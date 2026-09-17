import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SubscriptionPaymentMethod } from '../../../common/enums';
import {
  PERIOD_UNITS,
  type PeriodUnit,
} from '../../../common/subscription/subscription-period';

export class RenewSubscriptionDto {
  @ApiPropertyOptional({
    enum: PERIOD_UNITS,
    description: "Davr birligi: 'day' yoki 'month'. Standart — 'month'.",
  })
  @IsOptional()
  @IsIn(PERIOD_UNITS as unknown as string[])
  unit?: PeriodUnit;

  @ApiPropertyOptional({
    description:
      "Davr miqdori (kun: 1–730, oy: 1–36). `expiresAt` berilmasa shu ishlatiladi.",
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(730)
  count?: number;

  @ApiPropertyOptional({
    description:
      "Aniq tugash sanasi (maxsus kelishuv). Berilsa `count` e'tiborsiz qoladi.",
  })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @ApiProperty({ description: "To'langan summa" })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amount: number;

  @ApiPropertyOptional({ enum: SubscriptionPaymentMethod })
  @IsOptional()
  @IsEnum(SubscriptionPaymentMethod)
  method?: SubscriptionPaymentMethod;

  @ApiPropertyOptional({ description: "To'lov sanasi (bo'sh bo'lsa — hozir)" })
  @IsOptional()
  @IsDateString()
  paidAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class UpdateSubscriptionDto {
  @ApiPropertyOptional({
    description: "true bo'lsa muddat olib tashlanadi (cheksiz obuna)",
  })
  @IsOptional()
  @IsBoolean()
  unlimited?: boolean;

  @ApiPropertyOptional({ description: "Tugash sanasini qo'lda o'zgartirish" })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @ApiPropertyOptional({
    description: "Imtiyozli muhlat (kun). null — platforma defaulti",
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(90)
  graceDays?: number | null;

  @ApiPropertyOptional({ description: "Kelishilgan oylik to'lov" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  monthlyFee?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  billingNote?: string;
}

export class SubscriptionActionDto {
  @ApiPropertyOptional({ description: 'Sabab (jurnalga yoziladi)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

/**
 * To'lov yozuvini tuzatish. Davr (period) ataylab tahrirlanmaydi — u obuna
 * muddati bilan bog'langan. Davr xato bo'lsa yozuv bekor qilinib, qaytadan
 * kiritiladi.
 */
export class UpdateSubscriptionInvoiceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amount?: number;

  @ApiPropertyOptional({ enum: SubscriptionPaymentMethod })
  @IsOptional()
  @IsEnum(SubscriptionPaymentMethod)
  method?: SubscriptionPaymentMethod;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  paidAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

/** Korxona rahbari Click orqali obuna to‘laydi. */
export class ClickCheckoutDto {
  @ApiPropertyOptional({
    description: 'Necha oy (1–12). Standart — 1.',
    default: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  months?: number;
}
