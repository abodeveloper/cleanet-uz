import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsISO8601, IsOptional, ValidateIf } from 'class-validator';

export enum DateRangePeriod {
  TODAY = 'today',
  YESTERDAY = 'yesterday',
  LAST7 = 'last7',
  LAST30 = 'last30',
  THIS_WEEK = 'thisWeek',
  LAST_WEEK = 'lastWeek',
  THIS_MONTH = 'thisMonth',
  LAST_MONTH = 'lastMonth',
  THIS_YEAR = 'thisYear',
  CUSTOM = 'custom',
}

/**
 * Ro'yxatlarni vaqt bo'yicha filtrlash uchun umumiy mixin.
 * Sana maydonini (createdAt, deliveredAt, ...) har bir endpoint o'zi belgilaydi —
 * client faqat davr yoki oraliqni yuboradi.
 */
export class DateRangeQueryDto {
  @ApiPropertyOptional({
    enum: DateRangePeriod,
    description: "Tayyor vaqt oralig'i",
  })
  @IsOptional()
  @IsEnum(DateRangePeriod)
  period?: DateRangePeriod;

  @ApiPropertyOptional({
    description: 'Oraliq boshi (YYYY-MM-DD), faqat period=custom uchun',
  })
  @ValidateIf(
    (o: { period?: DateRangePeriod }) => o.period === DateRangePeriod.CUSTOM,
  )
  @IsISO8601()
  dateFrom?: string;

  @ApiPropertyOptional({
    description: 'Oraliq oxiri (YYYY-MM-DD), faqat period=custom uchun',
  })
  @ValidateIf(
    (o: { period?: DateRangePeriod }) => o.period === DateRangePeriod.CUSTOM,
  )
  @IsISO8601()
  dateTo?: string;
}
