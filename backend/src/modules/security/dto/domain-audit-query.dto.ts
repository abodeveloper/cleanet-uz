import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional, IsUUID } from 'class-validator';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';
import {
  DomainAuditAction,
  DomainAuditEntityType,
} from '../../../common/enums';

export const DOMAIN_AUDIT_CATEGORIES = ['all', 'settings', 'customers'] as const;

/** Domain audit: qidiruv + filtrlar. */
export class DomainAuditQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({ enum: DomainAuditEntityType })
  @IsOptional()
  @IsEnum(DomainAuditEntityType)
  entityType?: DomainAuditEntityType;

  @ApiPropertyOptional({ enum: DOMAIN_AUDIT_CATEGORIES })
  @IsOptional()
  @IsIn(DOMAIN_AUDIT_CATEGORIES)
  category?: (typeof DOMAIN_AUDIT_CATEGORIES)[number];

  @ApiPropertyOptional({ enum: DomainAuditAction })
  @IsOptional()
  @IsEnum(DomainAuditAction)
  action?: DomainAuditAction;

  @ApiPropertyOptional({ description: 'Ijrochi user id' })
  @IsOptional()
  @IsUUID()
  actorId?: string;
}
