import { ApiPropertyOptional, IntersectionType } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional } from 'class-validator';
import { CustomerSegment, CustomerSource } from '../../../common/enums';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import {
  CUSTOMER_STAGES,
  type CustomerStage,
} from '../../../common/utils/customer-stage.util';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';

export class CustomersListQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({ enum: ['true'], description: 'Faqat qarzli mijozlar' })
  @IsOptional()
  @IsIn(['true'])
  hasDebt?: string;

  @ApiPropertyOptional({
    enum: ['true'],
    description: 'Faqat ochiq (yopilmagan) buyurtmasi bor mijozlar',
  })
  @IsOptional()
  @IsIn(['true'])
  hasOpenOrder?: string;

  @ApiPropertyOptional({
    enum: ['true', 'false'],
    description: 'Joyi (xarita nuqtasi) kiritilgan / kiritilmagan mijozlar',
  })
  @IsOptional()
  @IsIn(['true', 'false'])
  hasLocation?: string;

  @ApiPropertyOptional({
    enum: ['yes', 'no'],
    description:
      'Aksiya SMS’iga rozilik: `yes` — rozi va SMS’dan voz kechmagan, `no` — qolganlar',
  })
  @IsOptional()
  @IsIn(['yes', 'no'])
  promoSms?: 'yes' | 'no';

  @ApiPropertyOptional({ enum: CustomerSegment })
  @IsOptional()
  @IsEnum(CustomerSegment)
  segment?: CustomerSegment;

  @ApiPropertyOptional({
    enum: CUSTOMER_STAGES,
    description: 'Bosqich: qiziqqan, mijoz, doimiy, yo‘qotilgan',
  })
  @IsOptional()
  @IsIn([...CUSTOMER_STAGES])
  stage?: CustomerStage;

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
