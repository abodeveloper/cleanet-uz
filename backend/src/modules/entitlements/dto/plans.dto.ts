import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { COMPANY_FEATURES } from '../../../common/entitlements/features';

export class CreatePlanDto {
  @ApiProperty({ description: 'Doimiy kod: kichik lotin harf, raqam, _' })
  @IsString()
  @Matches(/^[a-z][a-z0-9_]{1,31}$/)
  code: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  monthlyPrice?: number | null;

  @ApiProperty({ enum: COMPANY_FEATURES, isArray: true })
  @IsArray()
  @ArrayUnique()
  @IsIn(COMPANY_FEATURES, { each: true })
  features: string[];

  /** Yangi korxonalar shu tarifga tushsinmi (oldingi belgi olinadi). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  /** AI oylik $ (Cleanet kaliti). `null` — platformaniki; 0 — cheklanmagan. */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100_000)
  aiMonthlyUsd?: number | null;

  /** Bir kishiga kunlik AI savollari. `null` — platformaniki; 0 — cheklanmagan. */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(0)
  @Max(10_000)
  aiDailyUserLimit?: number | null;

  /** Oylik mijoz SMS qismlari. `null` — platformaniki; 0 — cheklanmagan. */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  smsMonthlyLimit?: number | null;
}

export class UpdatePlanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  monthlyPrice?: number | null;

  @ApiPropertyOptional({ enum: COMPANY_FEATURES, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(COMPANY_FEATURES, { each: true })
  features?: string[];

  /** `true` — yangi korxonalar shu tarifga; `false` rad etiladi (boshqasini belgilang). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  /** AI oylik $ (Cleanet kaliti). `null` — platformaniki; 0 — cheklanmagan. */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100_000)
  aiMonthlyUsd?: number | null;

  /** Bir kishiga kunlik AI savollari. `null` — platformaniki; 0 — cheklanmagan. */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(0)
  @Max(10_000)
  aiDailyUserLimit?: number | null;

  /** Oylik mijoz SMS qismlari. `null` — platformaniki; 0 — cheklanmagan. */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  smsMonthlyLimit?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder?: number;
}

export class SetCompanyPlanDto {
  @ApiProperty()
  @IsString()
  @MaxLength(32)
  planCode: string;

  /**
   * Kelishilgan oylik to'lov. Berilmasa — tarif narxi yoziladi (narxi bo'lsa);
   * `null` — summa olib tashlanadi.
   */
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  monthlyFee?: number | null;
}

export class SetOverrideDto {
  @ApiProperty({ enum: COMPANY_FEATURES })
  @IsIn(COMPANY_FEATURES)
  feature: string;

  @ApiProperty({ enum: ['grant', 'revoke', 'default'] })
  @IsIn(['grant', 'revoke', 'default'])
  mode: 'grant' | 'revoke' | 'default';
}
