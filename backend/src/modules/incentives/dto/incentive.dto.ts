import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { RATE_EFFECTIVE_PATTERN } from '../../payroll/rate-change/rate-change-rules';
import { IncentiveRewardMode } from '../../../entities/incentive-rule-version.entity';
import {
  IncentiveMetric,
  IncentivePeriod,
  IncentiveRewardKind,
  IncentiveScope,
} from '../../../entities/incentive-rule.entity';

export class IncentiveTierDto {
  @ApiProperty({ description: 'Chegara (birlikda: m² yoki buyurtma soni)' })
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  threshold: number;

  @ApiProperty({
    description: "Birlik uchun qo'shimcha (so'm/birlik) yoki qat'iy summa (so'm)",
  })
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  reward: number;
}

/**
 * Qachondan: `now` (= BUGUN, kun butunligicha), `tomorrow` yoki
 * `YYYY-MM-DD`. Kunlik qoidada «hozirdan» yo'q — kun bir butun hisoblanadi.
 */
class EffectiveDto {
  @ApiPropertyOptional({ description: 'now | tomorrow | YYYY-MM-DD' })
  @IsOptional()
  @IsString()
  @Matches(RATE_EFFECTIVE_PATTERN)
  effectiveFrom?: string;
}

export class CreateIncentiveRuleDto extends EffectiveDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  /** Nima sanaladi — rol shundan chiqadi (`INCENTIVE_METRICS`). */
  @ApiProperty({ enum: IncentiveMetric })
  @IsEnum(IncentiveMetric)
  metric: IncentiveMetric;

  @ApiProperty({ enum: IncentiveScope, description: 'team — jamoa rejasi, individual — shaxsiy maqsad' })
  @IsEnum(IncentiveScope)
  scope: IncentiveScope;

  @ApiProperty({ enum: IncentivePeriod })
  @IsEnum(IncentivePeriod)
  period: IncentivePeriod;

  @ApiProperty({ enum: IncentiveRewardKind })
  @IsEnum(IncentiveRewardKind)
  rewardKind: IncentiveRewardKind;

  @ApiProperty({ type: [IncentiveTierDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => IncentiveTierDto)
  tiers: IncentiveTierDto[];

  @ApiPropertyOptional({
    description:
      "Har bir xodim kamida, m² (jamoa qoidasi; 0 — cheklov yo'q)",
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10000)
  minMeasure?: number;

  @ApiPropertyOptional({
    enum: IncentiveRewardMode,
    description: 'ESKIRGAN — e’tiborsiz qoldiriladi, usul doim flat (eski mijozlar yuboradi)',
  })
  @IsOptional()
  @IsEnum(IncentiveRewardMode)
  rewardMode?: IncentiveRewardMode;
}

export class UpdateIncentiveRuleDto extends EffectiveDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ type: [IncentiveTierDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => IncentiveTierDto)
  tiers?: IncentiveTierDto[];

  @ApiPropertyOptional({ description: 'Har bir xodim kamida, m²' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10000)
  minMeasure?: number;

  @ApiPropertyOptional({
    enum: IncentiveRewardMode,
    description: 'ESKIRGAN — e’tiborsiz qoldiriladi, usul doim flat (eski mijozlar yuboradi)',
  })
  @IsOptional()
  @IsEnum(IncentiveRewardMode)
  rewardMode?: IncentiveRewardMode;
}

export class IncentiveEffectiveDto extends EffectiveDto {}

export class CancelIncentiveDto {
  @ApiProperty({ description: 'Sabab (majburiy)' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}
