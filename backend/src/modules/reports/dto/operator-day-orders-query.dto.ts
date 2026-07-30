import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, Matches } from 'class-validator';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';

/** Operator kunlik buyurtmalar drill-down. */
export class OperatorDayOrdersQueryDto extends DateRangeQueryDto {
  @ApiProperty({
    description: 'Biznes kuni (YYYY-MM-DD, UTC+5)',
    example: '2026-07-18',
  })
  @IsNotEmpty()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  day!: string;
}
