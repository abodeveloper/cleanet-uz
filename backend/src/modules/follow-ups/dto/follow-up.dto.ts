import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
} from '@nestjs/swagger';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';
import {
  CustomerCallLogType,
  CustomerFollowUpStatus,
  FollowUpKind,
  OperatorCallOutcome,
  OrderPriority,
  OrderLogisticsMode,
  OrderFulfillmentMode,
  FollowUpCallResult,
  QualityCallResult,
} from '../../../common/enums';
import { CreateCustomerDto } from '../../customers/dto/customer.dto';
import { ServicePriceOverrideDto } from '../../orders/dto/order.dto';

export class HandleOperatorCallDto {
  @ApiPropertyOptional()
  @ValidateIf((dto: HandleOperatorCallDto) => !dto.newCustomer)
  @IsUUID()
  customerId?: string;

  @ApiPropertyOptional()
  @ValidateIf((dto: HandleOperatorCallDto) => !dto.customerId)
  @ValidateNested()
  @Type(() => CreateCustomerDto)
  newCustomer?: CreateCustomerDto;

  @ApiProperty({ enum: OperatorCallOutcome })
  @IsEnum(OperatorCallOutcome)
  outcome: OperatorCallOutcome;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  followUpId?: string;

  @ApiPropertyOptional({
    enum: OrderFulfillmentMode,
    default: OrderFulfillmentMode.WORKSHOP,
  })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsEnum(OrderFulfillmentMode)
  fulfillmentMode?: OrderFulfillmentMode;

  @ApiPropertyOptional({
    description: 'Joyida yuvuvchi (faqat fulfillmentMode=on_site)',
  })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsUUID()
  onSiteWasherId?: string;

  @ApiPropertyOptional()
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsUUID()
  driverId?: string;

  @ApiPropertyOptional({
    description:
      'Yetkazish haydovchisi (ixtiyoriy). Olib kelish haydovchisi bilan bir xil bo‘lishi mumkin.',
  })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsUUID()
  deliveryDriverId?: string;

  @ApiPropertyOptional({
    enum: OrderLogisticsMode,
    default: OrderLogisticsMode.DRIVER,
  })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsEnum(OrderLogisticsMode)
  pickupMode?: OrderLogisticsMode;

  @ApiPropertyOptional({
    enum: OrderLogisticsMode,
    default: OrderLogisticsMode.DRIVER,
  })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsEnum(OrderLogisticsMode)
  deliveryMode?: OrderLogisticsMode;

  @ApiPropertyOptional()
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @ApiPropertyOptional({ description: 'Olib kelish haydovchisi uchun izoh' })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  driverNote?: string;

  @ApiPropertyOptional({
    description: 'Ixtiyoriy: olib kelish rejalashtirilgan vaqt (ISO)',
  })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsDateString()
  pickupScheduledAt?: string;

  @ApiPropertyOptional({ description: 'Joyida yuvuvchi uchun izoh' })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  onSiteNote?: string;

  @ApiPropertyOptional({
    description: 'Ixtiyoriy: joyida tashrif vaqti (ISO)',
  })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsDateString()
  onSiteScheduledAt?: string;

  @ApiPropertyOptional({ enum: OrderPriority })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsEnum(OrderPriority)
  priority?: OrderPriority;

  @ApiPropertyOptional({
    description: 'Tezkor belgisining sababi (ixtiyoriy)',
    maxLength: 500,
  })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsString()
  @MaxLength(500)
  priorityReason?: string;

  @ApiPropertyOptional({
    description: 'Mijozga va’da qilingan muddat (ISO)',
  })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsDateString()
  promisedAt?: string;

  @ApiPropertyOptional({ type: [ServicePriceOverrideDto] })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ServicePriceOverrideDto)
  servicePriceOverrides?: ServicePriceOverrideDto[];

  @ApiPropertyOptional()
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @Type(() => Number)
  discountPercent?: number;

  @ApiPropertyOptional()
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @Type(() => Number)
  discountValue?: number;

  @ApiProperty()
  @ValidateIf(
    (dto: HandleOperatorCallDto) =>
      dto.outcome === OperatorCallOutcome.FOLLOW_UP,
  )
  @IsDateString()
  followUpScheduledAt?: string;

  @ApiPropertyOptional()
  @ValidateIf(
    (dto: HandleOperatorCallDto) =>
      dto.outcome === OperatorCallOutcome.FOLLOW_UP,
  )
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  followUpNotes?: string;

  @ApiPropertyOptional()
  @ValidateIf(
    (dto: HandleOperatorCallDto) =>
      dto.outcome === OperatorCallOutcome.DECLINED,
  )
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  declinedNote?: string;
}

export class RescheduleFollowUpDto {
  @ApiProperty()
  @IsDateString()
  scheduledAt: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class CompleteFollowUpDto {
  @ApiProperty({ enum: FollowUpCallResult })
  @IsEnum(FollowUpCallResult)
  result: FollowUpCallResult;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  outcomeNote: string;
}

export class CancelFollowUpDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  outcomeNote?: string;
}

// Sifat baholash qo'ng'irog'ini yakunlash — mijoz bahosi + izoh.
// Norozilik (dissatisfied) natijasida izoh majburiy (shikoyat tafsiloti).
export class CompleteQualityCallDto {
  @ApiProperty({ enum: QualityCallResult })
  @IsEnum(QualityCallResult)
  result: QualityCallResult;

  @ApiProperty()
  @ValidateIf(
    (dto: CompleteQualityCallDto) =>
      dto.result === QualityCallResult.DISSATISFIED,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  note?: string;
}

export class FollowUpsQueueQueryDto extends SearchPaginationQueryDto {
  @ApiPropertyOptional({ enum: ['all', 'overdue', 'today', 'upcoming'] })
  @IsOptional()
  @IsString()
  filter?: 'all' | 'overdue' | 'today' | 'upcoming';

  @ApiPropertyOptional({
    enum: FollowUpKind,
    description: "Qo'ng'iroq turi (default: sales)",
  })
  @IsOptional()
  @IsEnum(FollowUpKind)
  kind?: FollowUpKind;

  @ApiPropertyOptional({
    enum: OrderFulfillmentMode,
    description:
      'Sifat navbati: bog‘langan buyurtma bajarish turi (sales uchun e’tiborsiz)',
  })
  @IsOptional()
  @IsEnum(OrderFulfillmentMode)
  fulfillmentMode?: OrderFulfillmentMode;
}

export class FollowUpsHistoryQueryDto extends SearchPaginationQueryDto {
  @ApiPropertyOptional({ enum: CustomerFollowUpStatus })
  @IsOptional()
  @IsEnum(CustomerFollowUpStatus)
  status?: CustomerFollowUpStatus;

  @ApiPropertyOptional({
    enum: FollowUpKind,
    description: "Qo'ng'iroq turi (default: sales)",
  })
  @IsOptional()
  @IsEnum(FollowUpKind)
  kind?: FollowUpKind;
}

export class CustomerCallLogsQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
  @ApiPropertyOptional({ enum: CustomerCallLogType })
  @IsOptional()
  @IsEnum(CustomerCallLogType)
  type?: CustomerCallLogType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  operatorId?: string;
}
