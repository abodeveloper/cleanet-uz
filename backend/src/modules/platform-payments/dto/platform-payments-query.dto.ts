import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import {
  SubscriptionInvoiceStatus,
  SubscriptionPaymentMethod,
} from '../../../common/enums';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';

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
  @IsIn(Object.values(SubscriptionPaymentMethod))
  method?: SubscriptionPaymentMethod;

  @ApiPropertyOptional({ description: 'Bitta korxona bo‘yicha filtr' })
  @IsOptional()
  @IsUUID()
  companyId?: string;
}
