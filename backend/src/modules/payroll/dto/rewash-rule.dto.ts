import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNumber, Max, Min } from 'class-validator';
import { RewashPenaltyMode } from '../../../entities/payroll-settings.entity';

/** Qayta yuvish qoidasi (`PUT /payroll/rewash/rule`). `rate_threshold` tanlanmaydi. */
export class SaveRewashRuleDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ enum: [RewashPenaltyMode.PER_RETURN, RewashPenaltyMode.FREE_QUOTA, RewashPenaltyMode.FLAT_IF_ANY] })
  @IsIn([RewashPenaltyMode.PER_RETURN, RewashPenaltyMode.FREE_QUOTA, RewashPenaltyMode.FLAT_IF_ANY])
  mode: RewashPenaltyMode;

  @ApiProperty({ description: "Jarima summasi (so'm)" })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amount: number;

  @ApiProperty({ description: 'Bepul limit (free_quota) yoki minimal son (flat_if_any)' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  freeQuota: number;

  @ApiProperty({ description: 'Sex ichida — yuvuvchi ulushi, %' })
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
