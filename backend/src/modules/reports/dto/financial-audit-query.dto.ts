import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';
import {
  FinancialAuditAction,
  FinancialAuditEntityType,
} from '../../../common/enums';

/** Moliyaviy audit jurnali: qidiruv + sahifalash + vaqt oralig'i + filtrlar. */
export class FinancialAuditQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({ enum: FinancialAuditEntityType })
  @IsOptional()
  @IsEnum(FinancialAuditEntityType)
  entityType?: FinancialAuditEntityType;

  @ApiPropertyOptional({ enum: FinancialAuditAction })
  @IsOptional()
  @IsEnum(FinancialAuditAction)
  action?: FinancialAuditAction;

  @ApiPropertyOptional({ description: 'Ijrochi user id' })
  @IsOptional()
  @IsUUID()
  actorId?: string;
}
