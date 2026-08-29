import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

export const PLATFORM_DASHBOARD_PERIODS = ['30', '90'] as const;
export type PlatformDashboardPeriod =
  (typeof PLATFORM_DASHBOARD_PERIODS)[number];

export class PlatformDashboardQueryDto {
  @ApiPropertyOptional({
    enum: PLATFORM_DASHBOARD_PERIODS,
    description: 'Trend / to‘lovlar davri (kun). Standart: 30',
  })
  @IsOptional()
  @IsIn(PLATFORM_DASHBOARD_PERIODS)
  period?: PlatformDashboardPeriod;
}
