import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import {
  SubscriptionInvoiceStatus,
  SubscriptionPaymentMethod,
} from '../../../common/enums';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';

/** Pul nima uchun kelgan: obuna yoki SMS balansini to‘ldirish. */
export const PLATFORM_PAYMENT_KINDS = ['subscription', 'sms'] as const;
export type PlatformPaymentKind = (typeof PLATFORM_PAYMENT_KINDS)[number];

/**
 * Platforma obuna to‘lovlari — barcha mijoz korxonalar bo‘yicha.
 * Platformaning o‘z korxonasi (super admin o‘tirgan) hisobga kirmaydi.
 */
export class PlatformPaymentsQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({ enum: SubscriptionInvoiceStatus })
  @IsOptional()
  @IsIn(Object.values(SubscriptionInvoiceStatus))
  status?: SubscriptionInvoiceStatus;

  @ApiPropertyOptional({ enum: SubscriptionPaymentMethod })
  @IsOptional()
  // `manual` — super admin SMS balansiga qo'lda qo'shgani (faqat SMS to'ldirishda).
  @IsIn([...Object.values(SubscriptionPaymentMethod), 'manual'])
  method?: SubscriptionPaymentMethod | 'manual';

  @ApiPropertyOptional({ enum: PLATFORM_PAYMENT_KINDS })
  @IsOptional()
  @IsIn(PLATFORM_PAYMENT_KINDS)
  kind?: PlatformPaymentKind;

  @ApiPropertyOptional({ description: 'Bitta korxona bo‘yicha filtr' })
  @IsOptional()
  @IsUUID()
  companyId?: string;
}
