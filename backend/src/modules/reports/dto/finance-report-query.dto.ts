import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional, IsUUID } from 'class-validator';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';
import {
  OrderFulfillmentMode,
  PaymentMethod,
  WaiverType,
} from '../../../common/enums';

/** Moliya hisobotlari (kirim, kechirimlar) uchun qidiruv + sahifalash + vaqt oralig'i. */
export class FinanceReportQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({
    enum: OrderFulfillmentMode,
    description: 'Barcha | olib ketib (workshop) | joyida (on_site)',
  })
  @IsOptional()
  @IsEnum(OrderFulfillmentMode)
  fulfillmentMode?: OrderFulfillmentMode;
}

/** Kechilgan summalar — kechish turi va kim kechgani bo‘yicha filtr. */
export class WaiversQueryDto extends FinanceReportQueryDto {
  @ApiPropertyOptional({
    enum: [...Object.values(WaiverType), 'none'],
    description: 'Kechish turi | none = turi ko‘rsatilmagan',
  })
  @IsOptional()
  @IsIn([...Object.values(WaiverType), 'none'])
  waiveType?: WaiverType | 'none';

  @ApiPropertyOptional({ description: 'Kim kechgani bo‘yicha filtr' })
  @IsOptional()
  @IsUUID()
  performedById?: string;
}

/** Kirim ro'yxati uchun qo'shimcha filtrlar. */
export class IncomeQueryDto extends FinanceReportQueryDto {
  @ApiPropertyOptional({ description: "To'lovni kim kiritgani bo'yicha filtr" })
  @IsOptional()
  @IsUUID()
  recordedById?: string;

  @ApiPropertyOptional({
    enum: PaymentMethod,
    description: "To'lov usuli bo'yicha filtr",
  })
  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;
}
