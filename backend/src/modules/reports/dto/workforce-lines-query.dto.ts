import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsUUID, Matches } from 'class-validator';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';

/** Xodim ish qatorlari drill-down (kun, xizmat yoki qayta yuvish). */
export class WorkforceLinesQueryDto extends DateRangeQueryDto {
  @ApiPropertyOptional({
    description: 'Biznes kuni (YYYY-MM-DD, UTC+5)',
    example: '2026-07-18',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  day?: string;

  @ApiPropertyOptional({ description: 'Xizmat ID' })
  @IsOptional()
  @IsUUID()
  serviceId?: string;

  @ApiPropertyOptional({ description: 'Buyurtma ID (shu buyurtmadagi buyumlar)' })
  @IsOptional()
  @IsUUID()
  orderId?: string;

  @ApiPropertyOptional({
    description: 'true — faqat qayta yuvishga qaytgan (RETURNED) yozuvlar',
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  rewash?: boolean;
}
