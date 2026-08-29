import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { DomainAuditAction } from '../../../common/enums';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';

/**
 * Platforma jurnalida faqat PLATFORMA darajasidagi hodisalar ko'rinadi.
 *
 * Korxonaning ichki yozuvlari (mijoz, xizmat, ish haqi) ataylab qo'shilmagan:
 * ular korxonaning o'z «Nazorat jurnali» sahifasida va super adminga har bir
 * mijozning ichki tahririni ko'rish kerak emas.
 */
export const PLATFORM_AUDIT_ENTITY_TYPES = ['company', 'subscription'] as const;
export type PlatformAuditEntityType =
  (typeof PLATFORM_AUDIT_ENTITY_TYPES)[number];

export class PlatformAuditQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({ enum: PLATFORM_AUDIT_ENTITY_TYPES })
  @IsOptional()
  @IsIn(PLATFORM_AUDIT_ENTITY_TYPES as unknown as string[])
  entityType?: PlatformAuditEntityType;

  @ApiPropertyOptional({ enum: DomainAuditAction })
  @IsOptional()
  @IsIn(Object.values(DomainAuditAction))
  action?: DomainAuditAction;

  @ApiPropertyOptional({ description: 'Bitta korxona bo‘yicha filtr' })
  @IsOptional()
  @IsUUID()
  companyId?: string;
}
