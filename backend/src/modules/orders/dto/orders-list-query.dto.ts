import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsISO8601,
  IsOptional,
  IsUUID,
  ValidateIf,
} from 'class-validator';
import { OrderLifecycleStatus, OrderType, OrderFulfillmentMode } from '../../../common/enums';
import { SearchPaginationQueryDto } from '../../../common/dto/search-query.dto';
import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';

export class OrdersListQueryDto extends SearchPaginationQueryDto {
  @ApiPropertyOptional({ description: "Mijoz bo'yicha filtrlash" })
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @ApiPropertyOptional({
    description: 'Faqat so‘rov yuborgan xodim ochgan buyurtmalar',
    type: Boolean,
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  mine?: boolean;

  @ApiPropertyOptional({ enum: OrderLifecycleStatus })
  @IsOptional()
  @IsEnum(OrderLifecycleStatus)
  status?: OrderLifecycleStatus;

  @ApiPropertyOptional({ enum: OrderType, description: 'Buyurtma turi' })
  @IsOptional()
  @IsEnum(OrderType)
  orderType?: OrderType;

  @ApiPropertyOptional({
    description: 'Faqat shoshilinch buyurtmalar',
    type: Boolean,
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  urgent?: boolean;

  @ApiPropertyOptional({
    enum: ['overdue', 'today'],
    description: "Va'da/yetkazish muddati bo'yicha tez filtr",
  })
  @IsOptional()
  @IsIn(['overdue', 'today'])
  deadline?: 'overdue' | 'today';

  @ApiPropertyOptional({
    description:
      'Faqat jarayondagi (yopilmagan) buyurtmalar — completed/cancelled emas',
    type: Boolean,
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  open?: boolean;

  @ApiPropertyOptional({
    description:
      'Faqat YOPILGAN buyurtmalar (completed/cancelled) — arxiv ko‘rinishi',
    type: Boolean,
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  closed?: boolean;

  @ApiPropertyOptional({ enum: OrderFulfillmentMode })
  @IsOptional()
  @IsEnum(OrderFulfillmentMode)
  fulfillmentMode?: OrderFulfillmentMode;

  @ApiPropertyOptional({
    enum: DateRangePeriod,
    description: "Yaratilgan sana bo'yicha davr",
  })
  @IsOptional()
  @IsEnum(DateRangePeriod)
  period?: DateRangePeriod;

  @ApiPropertyOptional({
    description: 'Oraliq boshi (YYYY-MM-DD), period=custom uchun',
  })
  @ValidateIf(
    (o: { period?: DateRangePeriod }) => o.period === DateRangePeriod.CUSTOM,
  )
  @IsISO8601()
  dateFrom?: string;

  @ApiPropertyOptional({
    description: 'Oraliq oxiri (YYYY-MM-DD), period=custom uchun',
  })
  @ValidateIf(
    (o: { period?: DateRangePeriod }) => o.period === DateRangePeriod.CUSTOM,
  )
  @IsISO8601()
  dateTo?: string;
}

export class OperatorReadyQueryDto extends SearchPaginationQueryDto {
  @ApiPropertyOptional({ enum: OrderType, description: 'Buyurtma turi' })
  @IsOptional()
  @IsEnum(OrderType)
  orderType?: OrderType;

  @ApiPropertyOptional({
    description: 'Faqat shoshilinch buyurtmalar',
    type: Boolean,
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  urgent?: boolean;

  @ApiPropertyOptional({
    enum: ['unscheduled', 'scheduled', 'dispatch'],
    description:
      'unscheduled = yetkazish vaqti kelishilmagan; scheduled = vaqt kelishilgan; dispatch = tsexdan berish kutilmoqda',
  })
  @IsOptional()
  @IsIn(['unscheduled', 'scheduled', 'dispatch'])
  scheduled?: 'unscheduled' | 'scheduled' | 'dispatch';

  @ApiPropertyOptional({
    enum: ['driver', 'customer'],
    description:
      'Faqat scheduled=dispatch: haydovchiga berish yoki mijoz o‘zi olib ketadi',
  })
  @IsOptional()
  @IsIn(['driver', 'customer'])
  deliveryMode?: 'driver' | 'customer';

  @ApiPropertyOptional({
    enum: ['overdue', 'today', 'upcoming'],
    description: "Yetkazish muddati bo'yicha filtr (scheduled uchun)",
  })
  @IsOptional()
  @IsIn(['overdue', 'today', 'upcoming'])
  urgency?: 'overdue' | 'today' | 'upcoming';

  @ApiPropertyOptional({
    enum: DateRangePeriod,
    description: "Yaratilgan sana bo'yicha davr",
  })
  @IsOptional()
  @IsEnum(DateRangePeriod)
  period?: DateRangePeriod;

  @ApiPropertyOptional({
    description: 'Oraliq boshi (YYYY-MM-DD), period=custom uchun',
  })
  @ValidateIf(
    (o: { period?: DateRangePeriod }) => o.period === DateRangePeriod.CUSTOM,
  )
  @IsISO8601()
  dateFrom?: string;

  @ApiPropertyOptional({
    description: 'Oraliq oxiri (YYYY-MM-DD), period=custom uchun',
  })
  @ValidateIf(
    (o: { period?: DateRangePeriod }) => o.period === DateRangePeriod.CUSTOM,
  )
  @IsISO8601()
  dateTo?: string;
}

export type IntakeIntent =
  | 'inbound'
  | 'came_back'
  | 'pickup'
  | 'rework'
  | 'returned'
  | 'customer'
  | 'storage'
  | 'reschedule'
  | 'unknown';

export class IntakeQueryDto extends SearchPaginationQueryDto {
  @ApiPropertyOptional({
    enum: [
      'pickup',
      'rework',
      'returned',
      'customer',
      'storage',
      'reschedule',
      'unknown',
    ],
    description: "Qabul niyati bo'yicha filtr",
  })
  @IsOptional()
  @IsIn([
    'inbound',
    'came_back',
    'pickup',
    'rework',
    'returned',
    'customer',
    'storage',
    'reschedule',
    'unknown',
  ])
  intent?: IntakeIntent;
}

export type WarehouseUrgency = 'overdue' | 'today' | 'upcoming';

export class WarehouseQueryDto extends SearchPaginationQueryDto {
  @ApiPropertyOptional({
    enum: [
      OrderLifecycleStatus.PENDING_STORAGE,
      OrderLifecycleStatus.IN_STORAGE,
    ],
    description: "Filtr: omborga qo'yish kutilmoqda yoki skladda",
  })
  @IsOptional()
  @IsEnum(OrderLifecycleStatus)
  status?: OrderLifecycleStatus;

  @ApiPropertyOptional({
    enum: ['overdue', 'today', 'upcoming'],
    description: "Olib berish muddati bo'yicha filtr",
  })
  @IsOptional()
  @IsIn(['overdue', 'today', 'upcoming'])
  urgency?: WarehouseUrgency;
}
