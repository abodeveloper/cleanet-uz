import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNumber, Max, Min } from 'class-validator';
import { RewashPenaltyMode } from '../../../entities/payroll-settings.entity';
import { MAX_REWASH_WINDOW } from '../rewash-penalty.rules';

/**
 * Qayta yuvish qoidasi (`PUT /payroll/rewash/rule`). Faqat ikki rejim:
 * «Har biriga» va «Limit + jarima» (oxirgi N ta ishda K tasi bepul).
 * `rate_threshold` va `flat_if_any` tanlanmaydi — faqat tarixda.
 */
export class SaveRewashRuleDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ enum: [RewashPenaltyMode.PER_RETURN, RewashPenaltyMode.FREE_QUOTA] })
  @IsIn([RewashPenaltyMode.PER_RETURN, RewashPenaltyMode.FREE_QUOTA])
  mode: RewashPenaltyMode;

  @ApiProperty({ description: "Jarima summasi (so'm)" })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amount: number;

  @ApiProperty({ description: 'Bepul limit — oynadagi bepul qaytishlar soni (K)' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  freeQuota: number;

  @ApiProperty({ description: 'Limit oynasi — xodimning oxirgi N ta ishi' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_REWASH_WINDOW)
  windowSize: number;

  @ApiProperty({ description: 'Tsex ichida — yuvuvchi ulushi, %' })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  internalWasherPercent: number;

  @ApiProperty({ description: 'Mijozdan — yuvuvchi ulushi, %' })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  clientWasherPercent: number;
}
