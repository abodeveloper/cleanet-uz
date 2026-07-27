import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';

export class DriverTasksQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({ enum: ['pickup', 'delivery', 'pickup-done'] })
  @IsOptional()
  @IsIn(['pickup', 'delivery', 'pickup-done'])
  phase?: 'pickup' | 'delivery' | 'pickup-done';

  /**
   * pickup: pool | assigned | en_route | picked_up
   * delivery: pool | assigned | en_route | delivered
   */
  @ApiPropertyOptional({
    enum: [
      'pool',
      'assigned',
      'en_route',
      'picked_up',
      'delivered',
      'scheduled',
      'delivering',
      'pending',
    ],
  })
  @IsOptional()
  @IsIn([
    'pool',
    'assigned',
    'en_route',
    'picked_up',
    'delivered',
    'scheduled',
    'delivering',
    'pending',
  ])
  stage?:
    | 'pool'
    | 'assigned'
    | 'en_route'
    | 'picked_up'
    | 'delivered'
    | 'scheduled'
    | 'delivering'
    | 'pending';

  @ApiPropertyOptional({
    enum: ['overdue', 'today', 'upcoming'],
    description: "Yetkazish muddati bo'yicha filtr (deliveryScheduledAt)",
  })
  @IsOptional()
  @IsIn(['overdue', 'today', 'upcoming'])
  urgency?: 'overdue' | 'today' | 'upcoming';
}
