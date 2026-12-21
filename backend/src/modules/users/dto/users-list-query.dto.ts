import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { UserRole } from '../../../common/enums';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';

export class UsersListQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  /**
   * `workshop` — «Tsex xodimi» chipi: yuvuvchi + qadoqlovchi birga (egasi
   * 2026-12-21, ikki rol webda bitta lavozim). Mobil ilova hali haqiqiy
   * rolni yuboradi — ikkalasi ham qabul qilinadi.
   */
  @ApiPropertyOptional({ enum: [...Object.values(UserRole), 'workshop'] })
  @IsOptional()
  @IsIn([...Object.values(UserRole), 'workshop'])
  role?: UserRole | 'workshop';

  /**
   * `no_face` — hisobi ochiq, lekin yuzi kiritilmagan: «Yuz orqali kirish»
   * yoqilgan korxonada bunday xodim tizimga KIRA OLMAYDI.
   */
  @ApiPropertyOptional({ enum: ['true', 'false', 'no_face'] })
  @IsOptional()
  @IsIn(['true', 'false', 'no_face'])
  isActive?: string;

  /** Ish haqi / asosiy maosh / asosiy+ish / belgilanmagan */
  @ApiPropertyOptional({
    enum: ['work_only', 'base_only', 'base_and_work', 'unset'],
  })
  @IsOptional()
  @IsIn(['work_only', 'base_only', 'base_and_work', 'unset'])
  payStructure?: 'work_only' | 'base_only' | 'base_and_work' | 'unset';
}
