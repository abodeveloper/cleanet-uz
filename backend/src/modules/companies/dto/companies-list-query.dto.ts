import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional, Matches } from 'class-validator';
import { SubscriptionStatus } from '../../../common/enums';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';

/**
 * Muddat bo'yicha filtr — obuna holatidan (`subscriptionStatus`) alohida,
 * chunki «faol» korxonaning ham muddati ertaga tugashi mumkin.
 */
export const SUBSCRIPTION_EXPIRY_FILTERS = [
  'expiring',
  'grace',
  'expired',
  'unlimited',
] as const;
export type SubscriptionExpiryFilter =
  (typeof SUBSCRIPTION_EXPIRY_FILTERS)[number];

/** Rahbar (company_admin) bo'yicha filtr — «kirish imkoni yo'q» korxonalar. */
export const COMPANY_ADMIN_FILTERS = ['none'] as const;
export type CompanyAdminFilter = (typeof COMPANY_ADMIN_FILTERS)[number];

/** Arxiv ko'rinishi: standart — faqat faollar. */
export const COMPANY_ARCHIVE_VIEWS = [
  'hide',
  'only',
  'cleanup',
  'all',
] as const;
export type CompanyArchiveView = (typeof COMPANY_ARCHIVE_VIEWS)[number];

export class CompaniesListQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({ enum: SubscriptionStatus })
  @IsOptional()
  @IsEnum(SubscriptionStatus)
  subscriptionStatus?: SubscriptionStatus;

  @ApiPropertyOptional({
    enum: SUBSCRIPTION_EXPIRY_FILTERS,
    description:
      'expiring — ogohlantirish oynasida, grace — imtiyozli muhlatda, expired — muhlat ham tugagan, unlimited — cheksiz',
  })
  @IsOptional()
  @IsIn(SUBSCRIPTION_EXPIRY_FILTERS)
  expiry?: SubscriptionExpiryFilter;

  @ApiPropertyOptional({
    enum: COMPANY_ARCHIVE_VIEWS,
    description:
      'hide — faqat faollar (standart), only — arxiv, cleanup — tozalashga tayyor, all — barchasi',
  })
  @IsOptional()
  @IsIn(COMPANY_ARCHIVE_VIEWS)
  archived?: CompanyArchiveView;

  @ApiPropertyOptional({
    enum: COMPANY_ADMIN_FILTERS,
    description:
      "none — faol rahbari yo'q korxonalar (hech kim tizimga kira olmaydi)",
  })
  @IsOptional()
  @IsIn(COMPANY_ADMIN_FILTERS)
  admin?: CompanyAdminFilter;

  /** Tarif kodi (`company_plans.code`) — «Tariflar» kartasidan shu ro'yxatga. */
  @ApiPropertyOptional({ description: 'Tarif kodi' })
  @IsOptional()
  @Matches(/^[a-z][a-z0-9_]{1,31}$/)
  plan?: string;
}
