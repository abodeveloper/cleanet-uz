import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import {
  PROMOTION_CHANNELS,
  PROMOTION_KINDS,
  PROMOTION_REWARD_TYPES,
  type PromotionChannel,
  type PromotionKind,
  type PromotionRewardType,
} from '../../../entities/promotion.entity';
import {
  PROMOTION_REPORT_PERIODS,
  type PromotionReportPeriod,
} from '../promotions-admin.service';

/** Kod: harf, raqam, «-» va «_», 3–32 belgi (katta-kichik farqsiz). */
export const PROMO_CODE_PATTERN = /^[A-Za-z0-9_-]{3,32}$/;

/**
 * Aksiyaning o'zgaradigan maydonlari. Kod, tur va chegirma qoidasi aksiya
 * ishlatilgandan keyin QULFLANADI (`PromotionsService.update`): bog'langan
 * ochiq buyurtmalar qoidani tirik o'qiydi, o'zgartirish mijozga berilgan
 * va'dani orqaga qarab buzardi.
 */
export class UpdatePromotionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 120)
  name?: string;

  @ApiPropertyOptional({ description: 'Promokod (faqat `code` turida)' })
  @IsOptional()
  @IsString()
  @Matches(PROMO_CODE_PATTERN)
  code?: string;

  @ApiPropertyOptional({ enum: PROMOTION_REWARD_TYPES })
  @IsOptional()
  @IsIn(PROMOTION_REWARD_TYPES)
  rewardType?: PromotionRewardType;

  @ApiPropertyOptional({ description: 'Foiz (1–100) yoki summa' })
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  rewardValue?: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(1)
  maxDiscount?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(1)
  minOrderAmount?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsDateString()
  startsAt?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsDateString()
  endsAt?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  totalLimit?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  perCustomerLimit?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  newCustomersOnly?: boolean;

  @ApiPropertyOptional({ enum: PROMOTION_CHANNELS, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsIn(PROMOTION_CHANNELS, { each: true })
  channels?: PromotionChannel[];

  /** «Do'st tavsiyasi»: taklif qilganga keyingi buyurtmaga summa. */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(1)
  referrerRewardAmount?: number | null;

  /** «Do'st tavsiyasi»: mukofot necha kun amal qiladi (standart 90). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  referrerValidDays?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreatePromotionDto extends UpdatePromotionDto {
  @ApiProperty()
  @IsString()
  @Length(1, 120)
  declare name: string;

  @ApiProperty({ enum: PROMOTION_KINDS })
  @IsIn(PROMOTION_KINDS)
  kind: PromotionKind;

  @ApiProperty({ enum: PROMOTION_REWARD_TYPES })
  @IsIn(PROMOTION_REWARD_TYPES)
  declare rewardType: PromotionRewardType;

  @ApiProperty()
  @IsNumber()
  @Min(0.01)
  declare rewardValue: number;
}

export class ApplyPromoCodeDto {
  @ApiProperty({ example: 'BAHOR20' })
  @IsString()
  @Length(1, 40)
  code: string;
}

export class PromotionReportQueryDto {
  @ApiPropertyOptional({ enum: PROMOTION_REPORT_PERIODS })
  @IsOptional()
  @IsIn(PROMOTION_REPORT_PERIODS)
  period?: PromotionReportPeriod;
}
