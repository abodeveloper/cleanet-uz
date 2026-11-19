import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';
import { FOLLOW_UP_DEFER_REASONS } from '../../../common/enums';
import {
  ORDER_REQUEST_DECLINE_REASONS,
  ORDER_REQUEST_SOURCES,
  type OrderRequestDeclineReason,
  type OrderRequestSource,
} from '../../../entities/customer-order-request.entity';

export class OrderRequestsQueryDto extends PaginationQueryDto {
  /** `open` — ochiq (qo'ng'iroq kutmoqda), `closed` — ko'rib chiqilgan. */
  @ApiPropertyOptional({ enum: ['open', 'closed'] })
  @IsOptional()
  @IsIn(['open', 'closed'])
  view?: 'open' | 'closed';

  /** Manba bo'yicha (`ORDER_REQUEST_SOURCES`); bo'sh — hammasi. */
  @ApiPropertyOptional({ enum: ORDER_REQUEST_SOURCES })
  @IsOptional()
  @IsIn([...ORDER_REQUEST_SOURCES])
  source?: OrderRequestSource;
}

/**
 * Qo'ng'iroq natijasi. «Kelishildi» bu yerda YO'Q: u buyurtma formasiga
 * olib boradi va so'rov buyurtma saqlanganda o'zi yopiladi.
 */
export class OrderRequestOutcomeDto {
  @ApiProperty({
    enum: ['no_answer', 'callback', 'declined', 'not_order', 'fake'],
  })
  @IsIn(['no_answer', 'callback', 'declined', 'not_order', 'fake'])
  result: 'no_answer' | 'callback' | 'declined' | 'not_order' | 'fake';

  @ApiPropertyOptional({ description: "Qayta qo'ng'iroq vaqti (callback)" })
  @IsOptional()
  @IsDateString()
  callbackAt?: string;

  @ApiPropertyOptional({
    enum: FOLLOW_UP_DEFER_REASONS,
    description: '«Keyinroq» sababi (callback)',
  })
  @IsOptional()
  @IsIn([...FOLLOW_UP_DEFER_REASONS])
  deferReason?: string;

  @ApiPropertyOptional({ enum: ORDER_REQUEST_DECLINE_REASONS })
  @IsOptional()
  @IsIn([...ORDER_REQUEST_DECLINE_REASONS])
  declineReason?: OrderRequestDeclineReason;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  /**
   * Ismi noma'lum odam — operator gaplashib bildi. Faqat `name_unknown`
   * belgili odamga yoziladi (tanish mijoz bu yerdan qayta nomlanmaydi).
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  customerName?: string;
}

export class OrderRequestPhoneDto {
  @ApiProperty({ example: '+998901234567' })
  @IsString()
  @MaxLength(32)
  phone: string;
}
