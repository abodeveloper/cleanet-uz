import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';

export class AiAssistantLogsQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({ description: 'Korxona bo‘yicha filtr' })
  @IsOptional()
  @IsUUID()
  companyId?: string;

  /**
   * Xodim bahosi bo'yicha: `down` — 👎 qo'yilganlar (sifatni yaxshilash
   * navbati), `up` — 👍, `failed` — javob chiqmaganlar.
   */
  @ApiPropertyOptional({ enum: ['down', 'up', 'failed'] })
  @IsOptional()
  @IsIn(['down', 'up', 'failed'])
  rating?: 'down' | 'up' | 'failed';
}
