import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';

/** Yuvuvchi: queued | washing | done. Qadoqlovchi: drying | queue | packaging | done */
export class WorkQueueQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({
    enum: ['queued', 'washing', 'done', 'drying', 'queue', 'packaging'],
    description:
      'Yuvuvchi: queued (navbat), washing (men yuvyapman), done (men yuvgan). Qadoqlovchi: drying (qurimoqda), queue (navbat), packaging (men qadoqlayapman), done (men qadoqlagan)',
  })
  @IsOptional()
  @IsIn(['queued', 'washing', 'done', 'drying', 'queue', 'packaging'])
  stage?: 'queued' | 'washing' | 'done' | 'drying' | 'queue' | 'packaging';

  /** Menejer (ikkala bo‘lim) uchun majburiy: wash | pack. Field rollarda e’tiborsiz. */
  @ApiPropertyOptional({ enum: ['wash', 'pack'] })
  @IsOptional()
  @IsIn(['wash', 'pack'])
  department?: 'wash' | 'pack';

  /** Yuvish bo‘limi id'si yoki `none` (bo‘limsiz). Noma'lum id — filtrsiz. */
  @ApiPropertyOptional({ description: 'Yuvish bo‘limi: id yoki none' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  washLine?: string;
}
