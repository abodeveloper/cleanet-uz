import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { UserRole } from '../../../common/enums';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';

export class UsersListQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({ enum: UserRole })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  isActive?: string;

  /** Ish haqi / asosiy maosh / asosiy+ish / belgilanmagan */
  @ApiPropertyOptional({
    enum: ['work_only', 'base_only', 'base_and_work', 'unset'],
  })
  @IsOptional()
  @IsIn(['work_only', 'base_only', 'base_and_work', 'unset'])
  payStructure?: 'work_only' | 'base_only' | 'base_and_work' | 'unset';
}
