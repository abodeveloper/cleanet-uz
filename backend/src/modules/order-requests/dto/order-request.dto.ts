import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

export class OrderRequestsQueryDto extends PaginationQueryDto {
  /** `open` — yangi (ko'rilmagan), `closed` — ko'rib chiqilgan. */
  @ApiPropertyOptional({ enum: ['open', 'closed'] })
  @IsOptional()
  @IsIn(['open', 'closed'])
  view?: 'open' | 'closed';
}

export class RejectOrderRequestDto {
  @ApiProperty({ description: 'Rad etish sababi (majburiy)' })
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  reason: string;
}
