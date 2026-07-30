import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';
import { OrderActivityType } from '../../../common/enums';

/** Buyurtma activity auditi: qidiruv + filtrlar. */
export class OrderActivityAuditQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({ enum: OrderActivityType })
  @IsOptional()
  @IsEnum(OrderActivityType)
  activityType?: OrderActivityType;

  @ApiPropertyOptional({ description: 'Ijrochi user id' })
  @IsOptional()
  @IsUUID()
  performedById?: string;
}
