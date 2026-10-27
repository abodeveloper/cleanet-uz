import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min, ValidateNested } from 'class-validator';
import {
  HEALTH_RULE_MAX,
  HEALTH_RULE_MIN,
} from '../../../common/settings/health-rules';

/** Bitta ko'rsatkichning ikki chegarasi, %: e'tibor va jiddiy. */
export class ThresholdPairDto {
  @Type(() => Number)
  @IsInt()
  @Min(HEALTH_RULE_MIN)
  @Max(HEALTH_RULE_MAX)
  warn: number;

  @Type(() => Number)
  @IsInt()
  @Min(HEALTH_RULE_MIN)
  @Max(HEALTH_RULE_MAX)
  crit: number;
}

/** Yuborilmagan ko'rsatkich — default; `crit < warn` serverda tuzatiladi. */
export class HealthRulesDto {
  @ApiPropertyOptional({ type: ThresholdPairDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ThresholdPairDto)
  latePct?: ThresholdPairDto;

  @ApiPropertyOptional({ type: ThresholdPairDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ThresholdPairDto)
  rewashPct?: ThresholdPairDto;

  @ApiPropertyOptional({ type: ThresholdPairDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ThresholdPairDto)
  cancelPct?: ThresholdPairDto;

  @ApiPropertyOptional({ type: ThresholdPairDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ThresholdPairDto)
  salesDropPct?: ThresholdPairDto;

  @ApiPropertyOptional({ type: ThresholdPairDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ThresholdPairDto)
  revenueDropPct?: ThresholdPairDto;

  @ApiPropertyOptional({ type: ThresholdPairDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ThresholdPairDto)
  oldDebtPct?: ThresholdPairDto;

  @ApiPropertyOptional({ type: ThresholdPairDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ThresholdPairDto)
  laborShareRisePp?: ThresholdPairDto;

  @ApiPropertyOptional({ type: ThresholdPairDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ThresholdPairDto)
  expenseGrowthPct?: ThresholdPairDto;

  @ApiPropertyOptional({ type: ThresholdPairDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ThresholdPairDto)
  netResultDropPct?: ThresholdPairDto;

  @ApiPropertyOptional({ type: ThresholdPairDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ThresholdPairDto)
  driverLatePct?: ThresholdPairDto;
}
