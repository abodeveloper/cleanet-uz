import { RATING_REASONS } from '../../../common/settings/customer-bot';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  Max,
  Min,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
} from '@nestjs/swagger';
import {
  TIME_WINDOW_KINDS,
  type TimeWindowKind,
} from '../../../common/utils/time-window.util';
import { EXPECTED_ITEMS_MAX } from '../../../common/utils/expected-items.util';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangeQueryDto } from '../../../common/dto/date-range-query.dto';
import {
  CustomerCallLogType,
  CustomerFollowUpStatus,
  CustomerSatisfaction,
  FollowUpKind,
  OperatorCallOutcome,
  OrderType,
  OrderLogisticsMode,
  OrderFulfillmentMode,
  FollowUpCallResult,
  FollowUpDeferReason,
  OperatorDeclineReason,
  QualityCallResult,
} from '../../../common/enums';
import {
  CreateCustomerDto,
  UpdateCustomerLocationDto,
} from '../../customers/dto/customer.dto';
import {
  ExpectedItemDto,
  OrderServiceAddonDto,
  ServicePriceOverrideDto,
} from '../../orders/dto/order.dto';
import {
  CONTACT_CHANNELS,
  type ContactChannel,
} from '../../../entities/customer-order-request.entity';

export class HandleOperatorCallDto {
  @ApiPropertyOptional()
  @ValidateIf((dto: HandleOperatorCallDto) => !dto.newCustomer)
  @IsUUID()
  customerId?: string;

  /** Buyurtma ochishda: mijoz aksiya SMS'iga rozi (formada standartda belgilangan). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  promoSmsConsent?: boolean;

  @ApiPropertyOptional()
  @ValidateIf((dto: HandleOperatorCallDto) => !dto.customerId)
  @ValidateNested()
  @Type(() => CreateCustomerDto)
  newCustomer?: CreateCustomerDto;

  /**
   * Mavjud mijoz manzili/nuqtasi — qo‘ng‘iroqda yangilanishi mumkin.
   * Faqat `customerId` bilan; yangi mijozda manzil `newCustomer` ichida.
   */
  /**
   * Ismi noma'lum odam (javobsiz qo'ng'iroqdan saqlangan) — operator
   * gaplashib ismini bildi. Faqat `customerId` bilan va faqat belgi bor
   * odamda ishlatiladi; tanish mijozning ismi bu yerdan o'zgarmaydi.
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  customerName?: string;

  @ApiPropertyOptional({ type: UpdateCustomerLocationDto })
  @ValidateIf((dto: HandleOperatorCallDto) => Boolean(dto.customerId))
  @IsOptional()
  @ValidateNested()
  @Type(() => UpdateCustomerLocationDto)
  customerLocation?: UpdateCustomerLocationDto;

  @ApiProperty({ enum: OperatorCallOutcome })
  @IsEnum(OperatorCallOutcome)
  outcome: OperatorCallOutcome;

  /**
   * Odam QANDAY bog'landi (`CONTACT_CHANNELS`). Web formada majburiy; eski
   * mobil yubormaydi — bo'sh bo'lsa murojaat «qo'ng'iroq» bo'lib yoziladi.
   */
  @ApiPropertyOptional({ enum: CONTACT_CHANNELS })
  @IsOptional()
  @IsIn([...CONTACT_CHANNELS])
  channel?: ContactChannel;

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

  @ApiPropertyOptional({
    nullable: false,
    description: 'Kelishilgan oraliq OXIRI (ISO) — `time-window.util.ts`',
  })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsDateString()
  pickupWindowEnd?: string;

  @ApiPropertyOptional({
    enum: TIME_WINDOW_KINDS,
    nullable: false,
    description: 'exact | range | until | day; bo‘sh = aniq vaqt',
  })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsIn(TIME_WINDOW_KINDS)
  pickupWindowKind?: TimeWindowKind;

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

  @ApiPropertyOptional({ enum: OrderType })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsEnum(OrderType)
  orderType?: OrderType;

  @ApiPropertyOptional({ description: 'Darhol shoshilinch qilib ochish' })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsBoolean()
  isUrgent?: boolean;

  @ApiPropertyOptional({
    description: 'Shoshilinchga olish sababi (isUrgent bo‘lsa majburiy)',
    maxLength: 500,
  })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsString()
  @MaxLength(500)
  urgentReason?: string;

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

  @ApiPropertyOptional({ type: [OrderServiceAddonDto] })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => OrderServiceAddonDto)
  serviceAddons?: OrderServiceAddonDto[];

  /** Mijoz aytgan taxminiy buyumlar («3 ta gilam») — summaga kirmaydi. */
  @ApiPropertyOptional({ type: [ExpectedItemDto] })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(EXPECTED_ITEMS_MAX)
  @ValidateNested({ each: true })
  @Type(() => ExpectedItemDto)
  expectedItems?: ExpectedItemDto[];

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

  /** Aksiya promokodi — `CreateOrderDto.promoCode` bilan bir xil. */
  @ApiPropertyOptional({ example: 'BAHOR20' })
  @ValidateIf(
    (dto: HandleOperatorCallDto) => dto.outcome === OperatorCallOutcome.ORDER,
  )
  @IsOptional()
  @IsString()
  @MaxLength(40)
  promoCode?: string;

  @ApiProperty()
  @ValidateIf(
    (dto: HandleOperatorCallDto) =>
      dto.outcome === OperatorCallOutcome.FOLLOW_UP,
  )
  @IsDateString()
  followUpScheduledAt?: string;

  @ApiProperty({ enum: FollowUpDeferReason })
  @ValidateIf(
    (dto: HandleOperatorCallDto) =>
      dto.outcome === OperatorCallOutcome.FOLLOW_UP,
  )
  @IsEnum(FollowUpDeferReason)
  followUpReasonCategory?: FollowUpDeferReason;

  @ApiPropertyOptional()
  @ValidateIf(
    (dto: HandleOperatorCallDto) =>
      dto.outcome === OperatorCallOutcome.FOLLOW_UP &&
      dto.followUpReasonCategory === FollowUpDeferReason.OTHER,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  followUpNotes?: string;

  @ApiProperty({ enum: OperatorDeclineReason })
  @ValidateIf(
    (dto: HandleOperatorCallDto) =>
      dto.outcome === OperatorCallOutcome.DECLINED,
  )
  @IsEnum(OperatorDeclineReason)
  declinedReasonCategory?: OperatorDeclineReason;

  @ApiPropertyOptional()
  @ValidateIf(
    (dto: HandleOperatorCallDto) =>
      dto.outcome === OperatorCallOutcome.DECLINED &&
      dto.declinedReasonCategory === OperatorDeclineReason.OTHER,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  declinedNote?: string;
}

/** Promokodni buyurtma saqlanmasdan tekshirish; yangi mijozda `customerId` yo'q. */
export class CheckOrderPromoDto {
  @ApiProperty({ example: 'BAHOR20' })
  @IsString()
  @Length(1, 40)
  code: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  customerId?: string;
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

  @ApiPropertyOptional()
  @ValidateIf(
    (dto: CompleteFollowUpDto) =>
      dto.result === FollowUpCallResult.CALL_LATER,
  )
  @IsDateString()
  followUpScheduledAt?: string;

  @ApiPropertyOptional({ enum: FollowUpDeferReason })
  @ValidateIf(
    (dto: CompleteFollowUpDto) =>
      dto.result === FollowUpCallResult.CALL_LATER,
  )
  @IsEnum(FollowUpDeferReason)
  followUpReasonCategory?: FollowUpDeferReason;

  @ApiPropertyOptional()
  @ValidateIf(
    (dto: CompleteFollowUpDto) =>
      dto.result === FollowUpCallResult.CALL_LATER &&
      dto.followUpReasonCategory === FollowUpDeferReason.OTHER,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  followUpNotes?: string;

  @ApiPropertyOptional({ enum: OperatorDeclineReason })
  @ValidateIf(
    (dto: CompleteFollowUpDto) => dto.result === FollowUpCallResult.DECLINED,
  )
  @IsEnum(OperatorDeclineReason)
  declinedReasonCategory?: OperatorDeclineReason;

  @ApiPropertyOptional()
  @ValidateIf(
    (dto: CompleteFollowUpDto) =>
      dto.result === FollowUpCallResult.DECLINED &&
      dto.declinedReasonCategory === OperatorDeclineReason.OTHER,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  declinedNote?: string;

  @ApiPropertyOptional()
  @ValidateIf(
    (dto: CompleteFollowUpDto) =>
      dto.result === FollowUpCallResult.UNREACHABLE,
  )
  @IsDateString()
  retryScheduledAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  outcomeNote?: string;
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

  /**
   * Baho 1–5 — botdagi bilan BIR shkala (2026-11-22). Berilsa natija undan
   * hisoblanadi: 4–5 rozi, 3 o'rtacha, 1–2 norozi; 1–3 — shikoyat.
   */
  @ApiPropertyOptional({ minimum: 1, maximum: 5 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  /** Izoh — 1–3 bahoda sabab tanlanmagan bo'lsa majburiy (servisda). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;

  /** Muammoli buyumlar (ixtiyoriy; bo'sh — butun buyurtma). */
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  itemIds?: string[];

  /** Sabab — botdagi tugmalar bilan bitta ro'yxat (`RATING_REASONS`). */
  @ApiPropertyOptional({ enum: RATING_REASONS })
  @IsOptional()
  @IsIn(RATING_REASONS as unknown as string[])
  reason?: string;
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

export class FollowUpsHistoryQueryDto extends IntersectionType(
  SearchPaginationQueryDto,
  DateRangeQueryDto,
) {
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

  @ApiPropertyOptional({ enum: CustomerSatisfaction })
  @IsOptional()
  @IsEnum(CustomerSatisfaction)
  satisfaction?: CustomerSatisfaction;

  @ApiPropertyOptional({
    description: "Satisfaction null — bog'lana olmadi (faqat quality)",
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  unreachable?: boolean;

  @ApiPropertyOptional({ enum: OrderFulfillmentMode })
  @IsOptional()
  @IsEnum(OrderFulfillmentMode)
  fulfillmentMode?: OrderFulfillmentMode;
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
