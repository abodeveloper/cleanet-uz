import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsIn, IsOptional, IsUUID } from 'class-validator';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';
import { SecurityAuditEvent } from '../../../common/enums';

export const SECURITY_AUDIT_CATEGORIES = ['all', 'auth', 'users'] as const;
export type SecurityAuditCategory = (typeof SECURITY_AUDIT_CATEGORIES)[number];

/** Xavfsizlik auditi: qidiruv + sahifalash + vaqt + filtrlar. */
export class SecurityAuditQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({ enum: SecurityAuditEvent })
  @IsOptional()
  @IsEnum(SecurityAuditEvent)
  event?: SecurityAuditEvent;

  /** all | auth (login/parol) | users (xodim CRUD / admin reset) */
  @ApiPropertyOptional({ enum: SECURITY_AUDIT_CATEGORIES })
  @IsOptional()
  @IsIn(SECURITY_AUDIT_CATEGORIES)
  category?: SecurityAuditCategory;

  @ApiPropertyOptional({ description: 'Ijrochi (kim) user id' })
  @IsOptional()
  @IsUUID()
  actorId?: string;

  @ApiPropertyOptional({ description: 'true | false' })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === true || value === 'true') return true;
    if (value === false || value === 'false') return false;
    return undefined;
  })
  @IsBoolean()
  success?: boolean;
}
