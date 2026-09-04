import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { CustomerSegment, CustomerSource } from '../../../common/enums';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';

export class CustomersListQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({ enum: ['true'], description: 'Faqat qarzli mijozlar' })
  @IsOptional()
  @IsIn(['true'])
  hasDebt?: string;

  @ApiPropertyOptional({ enum: CustomerSegment })
  @IsOptional()
  @IsEnum(CustomerSegment)
  segment?: CustomerSegment;

  @ApiPropertyOptional({ enum: CustomerSource })
  @IsOptional()
  @IsEnum(CustomerSource)
  source?: CustomerSource;

  @ApiPropertyOptional({
    enum: ['true', 'false', 'all'],
    description: 'Default: faqat faol mijozlar',
  })
  @IsOptional()
  @IsIn(['true', 'false', 'all'])
  isActive?: string;
}
