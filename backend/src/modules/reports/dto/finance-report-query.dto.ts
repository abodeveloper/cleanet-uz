import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';
import { PaymentMethod } from '../../../common/enums';

/** Moliya hisobotlari (kirim, kechirimlar) uchun qidiruv + sahifalash + vaqt oralig'i. */
export class FinanceReportQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {}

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
