import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { OrderFulfillmentMode } from '../../../common/enums';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';

/** Hisobotlar: sana oralig‘i + ixtiyoriy bajarish rejimi (sex / joyida). */
export class ReportsQueryDto extends DateRangeQueryDto {
  @ApiPropertyOptional({
    enum: OrderFulfillmentMode,
    description: 'Barcha | sex (workshop) | joyida (on_site)',
  })
  @IsOptional()
  @IsEnum(OrderFulfillmentMode)
  fulfillmentMode?: OrderFulfillmentMode;
}
