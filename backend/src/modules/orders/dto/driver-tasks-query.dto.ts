import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';

export class DriverTasksQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({ enum: ['pickup', 'delivery', 'pickup-done', 'on_site'] })
  @IsOptional()
  @IsIn(['pickup', 'delivery', 'pickup-done', 'on_site'])
  phase?: 'pickup' | 'delivery' | 'pickup-done' | 'on_site';

  /**
   * pickup: pool | assigned | en_route | in_van | picked_up
   * delivery: pool | assigned | en_route | delivered
   * on_site: pool | assigned | en_route | working | done
   */
  @ApiPropertyOptional({
    enum: [
      'pool',
      'assigned',
      'en_route',
      'in_van',
      'picked_up',
      'delivered',
      'scheduled',
      'delivering',
      'pending',
      'working',
      'done',
    ],
  })
  @IsOptional()
  @IsIn([
    'pool',
    'assigned',
    'en_route',
    'in_van',
    'picked_up',
    'delivered',
    'scheduled',
    'delivering',
    'pending',
    'working',
    'done',
  ])
  stage?:
    | 'pool'
    | 'assigned'
    | 'en_route'
    | 'in_van'
    | 'picked_up'
    | 'delivered'
    | 'scheduled'
    | 'delivering'
    | 'pending'
    | 'working'
    | 'done';

  @ApiPropertyOptional({
    enum: ['overdue', 'today', 'upcoming'],
    description: "Yetkazish muddati bo'yicha filtr (deliveryScheduledAt)",
  })
  @IsOptional()
  @IsIn(['overdue', 'today', 'upcoming'])
  urgency?: 'overdue' | 'today' | 'upcoming';
}
