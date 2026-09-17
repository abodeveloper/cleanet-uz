import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { ServiceFulfillmentScope } from '../../../common/enums';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';

export class ServicesListQueryDto extends SearchPaginationQueryDto {
  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  isActive?: string;

  @ApiPropertyOptional({ enum: ServiceFulfillmentScope })
  @IsOptional()
  @IsEnum(ServiceFulfillmentScope)
  fulfillmentScope?: ServiceFulfillmentScope;
}
