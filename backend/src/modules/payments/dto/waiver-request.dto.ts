import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { StaffLiabilitySettlementMethod } from '../../../common/enums';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';

/** Qo‘lda yopish — hisobga yozish faqat rad etish oqimida. */
const MANUAL_SETTLEMENT_METHODS = [
  StaffLiabilitySettlementMethod.CASH,
  StaffLiabilitySettlementMethod.PAYROLL,
] as const;

export class RejectWaiverRequestDto {
  @ApiProperty({ description: 'Rad etish sababi' })
  @IsString()
  @MaxLength(500)
  rejectReason: string;
}

export class SettleStaffLiabilityDto {
  @ApiProperty({ enum: MANUAL_SETTLEMENT_METHODS })
  @IsIn(MANUAL_SETTLEMENT_METHODS)
  method: (typeof MANUAL_SETTLEMENT_METHODS)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

/** Kechish jarimalari ro‘yxati — qidiruv, xodim, sana. */
export class StaffLiabilitiesQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({ description: 'Xodim bo‘yicha filtr' })
  @IsOptional()
  @IsUUID()
  workerId?: string;
}
