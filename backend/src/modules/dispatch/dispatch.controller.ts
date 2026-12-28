import { Body, Controller, Get, Param, Post, Put, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import {
  SerialId,
  SerialWritesInterceptor,
} from '../../common/concurrency/serial-writes.interceptor';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  DISPATCH_DELIVERY_PER_TRIP_LIMIT,
  DISPATCH_PICKUP_AHEAD_LIMIT,
  DISPATCH_MODES,
  type RouteLeg,
} from '../../common/settings/dispatch-rules';
import {
  DriverReturnRequestDto,
  OrderTransferCreateDto,
} from '../orders/dto/order.dto';
import { OrderDispatchService } from './order-dispatch.service';
import { DriverDutyService } from './driver-duty.service';
import { DispatchRequestsService } from './dispatch-requests.service';
import { OrderTransferService } from './order-transfer.service';
import { ManagerGate } from '../../common/decorators/requires-action.decorator';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';

class DispatchSettingsDto {
  @IsOptional()
  @IsIn(DISPATCH_MODES as unknown as string[])
  mode?: (typeof DISPATCH_MODES)[number];

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
  offersFrom?: string;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
  from?: string;

  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
  to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(DISPATCH_PICKUP_AHEAD_LIMIT)
  pickupAhead?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(DISPATCH_DELIVERY_PER_TRIP_LIMIT)
  deliveryPerTrip?: number;

  /** Eski mijozlar yuboradi — e'tiborga olinmaydi (o'rnini `pickupAhead` egalladi). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxOpen?: number;
}

class ReturnRequestRejectDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

class StartDutyDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  lat?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  lng?: number;
}

class LastOrdersDto {
  @IsBoolean()
  on: boolean;
}

class LegQueryDto {
  @IsIn(['pickup', 'delivery'])
  leg: RouteLeg;
}

/** Bitta so'rovda yo'l hisobi og'ir — bir marta shuncha buyurtma. */
const PLAN_MAX_ORDERS = 30;

class DispatchPlanOrderDto extends LegQueryDto {
  @IsUUID()
  id: string;
}

class DispatchPlanDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(PLAN_MAX_ORDERS)
  @ValidateNested({ each: true })
  @Type(() => DispatchPlanOrderDto)
  orders: DispatchPlanOrderDto[];
}

const DISPATCHERS = [UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN];

/**
 * Taqsimlash: usul sozlamasi, «kimga berish» tavsiyasi, haydovchining
 * qaytarish so'rovi va haydovchidan haydovchiga berish takliflari.
 */
@ApiTags('Dispatch')
@ApiBearerAuth()
@UseGuards(RolesGuard, ActionPermissionGuard)
@UseInterceptors(SerialWritesInterceptor)
@Controller('dispatch')
export class DispatchController {
  constructor(
    private readonly dispatch: OrderDispatchService,
    private readonly duty: DriverDutyService,
    private readonly requests: DispatchRequestsService,
    private readonly transfers: OrderTransferService,
  ) {}

  @Get('settings')
  @Roles(...DISPATCHERS)
  @ApiOperation({ summary: 'Taqsimlash usuli (qo‘lda / tavsiya / avtomatik)' })
  settings() {
    return this.dispatch.getSettings();
  }

  @Put('settings')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Taqsimlash usulini saqlash (faqat rahbar)' })
  saveSettings(@Body() dto: DispatchSettingsDto) {
    return this.dispatch.saveSettings(dto);
  }

  @Post('call-drivers')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
  @Roles(...DISPATCHERS)
  @ApiOperation({ summary: '«Haydovchilarni chaqirish» — ishda bo‘lmagan haydovchilarga xabar' })
  callDrivers(@CurrentUser() user: AuthUser) {
    return this.requests.callDrivers(user);
  }

  @Get('orders/:id/suggestions')
  @Roles(...DISPATCHERS)
  @ApiOperation({ summary: 'Buyurtmani kimga berish qulay — tavsiya' })
  suggestions(@Param('id') id: string, @Query() q: LegQueryDto) {
    return this.dispatch.suggestions(id, q.leg);
  }

  @Post('plan')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
  @Roles(...DISPATCHERS)
  @ApiOperation({ summary: '«Tavsiya bo‘yicha berish» — reja (hech narsa yozilmaydi)' })
  plan(@Body() dto: DispatchPlanDto) {
    return this.dispatch.plan(dto.orders);
  }

  @Get('duty/me')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Haydovchining bugungi ish kuni' })
  myDuty(@CurrentUser() user: AuthUser) {
    return this.duty.myDuty(user);
  }

  @Post('duty/start')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: '«Ishni boshlash» — tizim buyurtma bera boshlaydi' })
  startDuty(@CurrentUser() user: AuthUser, @Body() dto: StartDutyDto) {
    const point = dto.lat != null && dto.lng != null ? { lat: dto.lat, lng: dto.lng } : null;
    return this.duty.startDuty(user, point);
  }

  @Post('duty/end')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: '«Ishni tugatish» — safar va mashina navbati yopiladi' })
  endDuty(@CurrentUser() user: AuthUser) {
    return this.duty.endDuty(user);
  }

  @Post('duty/last-orders')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: '«Oxirgi buyurtmalar» — tizim yangi buyurtma bermaydi' })
  lastOrders(@CurrentUser() user: AuthUser, @Body() dto: LastOrdersDto) {
    return this.duty.setLastOrders(user, dto.on);
  }

  @Post('orders/:id/return-request')
  @SerialId('order')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Dispetcher biriktirgan buyurtmani qaytarish so‘rovi' })
  returnRequest(
    @Param('id') id: string,
    @Body() dto: DriverReturnRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.requests.returnRequest(id, dto, user);
  }

  @Post('return-requests/:id/reject')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
  @Roles(...DISPATCHERS)
  @ApiOperation({ summary: 'Qaytarish so‘rovini rad etish — buyurtma haydovchida qoladi' })
  rejectReturnRequest(
    @Param('id') id: string,
    @Body() dto: ReturnRequestRejectDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.requests.rejectReturnRequest(id, dto.note, user);
  }

  @Get('transfers')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Menga kelgan va men yuborgan berish takliflari' })
  myTransfers(@CurrentUser() user: AuthUser) {
    return this.transfers.mine(user);
  }

  @Get('orders/:id/transfer-targets')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Buyurtmani kimga berish mumkin (ishdagi haydovchilar)' })
  transferTargets(
    @Param('id') id: string,
    @Query() q: LegQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.transfers.targets(id, q.leg, user);
  }

  @Post('orders/:id/transfer')
  @SerialId('order')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Buyurtmani boshqa haydovchiga berish taklifi' })
  createTransfer(
    @Param('id') id: string,
    @Body() dto: OrderTransferCreateDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.transfers.create(id, dto, user);
  }

  @Post('transfers/:id/accept')
  @Roles(UserRole.DRIVER)
  accept(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.transfers.accept(id, user);
  }

  @Post('transfers/:id/reject')
  @Roles(UserRole.DRIVER)
  reject(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.transfers.reject(id, user);
  }

  @Post('transfers/:id/cancel')
  @Roles(UserRole.DRIVER)
  cancel(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.transfers.cancel(id, user);
  }
}
