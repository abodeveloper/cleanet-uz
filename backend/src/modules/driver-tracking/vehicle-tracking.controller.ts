import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import {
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
import { Public, Roles } from '../../common/decorators/roles.decorator';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { UserRole } from '../../common/enums';
import { RequiresAction } from '../../common/decorators/requires-action.decorator';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import type { TraccarEventForward, TraccarForward } from './vehicle-tracking-rules';
import {
  ENGINE_ACTIONS,
  ENGINE_CHANNELS,
  type EngineAction,
  type EngineChannel,
} from './vehicle-engine-rules';
import { OrderVisitService } from './order-visit.service';
import { VehicleEngineService } from './vehicle-engine.service';
import { VehicleReportService } from './vehicle-report.service';
import { VehicleTrackingService } from './vehicle-tracking.service';
import { VehicleZoneService } from './vehicle-zone.service';

class VehicleDto {
  @IsString()
  @MaxLength(80)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  plateNumber?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  trackerId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  simPhone?: string | null;
}

class ListQueryDto {
  @IsOptional()
  @IsIn(['1', 'true'])
  archived?: string;
}

class AssignDriverDto {
  /** Bo'sh — mashinani hech kim haydamayapti. */
  @IsOptional()
  @IsUUID()
  driverId?: string | null;
}

class PickVehicleDto {
  /** Bo'sh — «Mashinasiz». */
  @IsOptional()
  @IsUUID()
  vehicleId?: string | null;
}

class AfterHoursDto {
  @IsBoolean()
  enabled: boolean;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  from: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  to: string;
}

class SpeedLimitDto {
  @IsBoolean()
  enabled: boolean;

  @IsInt()
  @Min(20)
  @Max(200)
  kmh: number;
}

class ReturnToBaseDto {
  @IsBoolean()
  enabled: boolean;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  time: string;
}

class VehicleRulesDto {
  @ValidateNested()
  @Type(() => AfterHoursDto)
  afterHours: AfterHoursDto;

  @ValidateNested()
  @Type(() => SpeedLimitDto)
  speedLimit: SpeedLimitDto;

  /** Ixtiyoriy — eski mijoz yubormaydi (yo'q bo'lsa saqlangani qoladi). */
  @IsOptional()
  @ValidateNested()
  @Type(() => ReturnToBaseDto)
  returnToBase?: ReturnToBaseDto;
}

class ZoneDto {
  @IsString()
  @MaxLength(60)
  name: string;

  /** «Sex» hududida yuborilmaydi — markazi sex nuqtasidan. */
  @IsOptional()
  @IsNumber()
  lat?: number;

  @IsOptional()
  @IsNumber()
  lng?: number;

  @IsInt()
  radiusM: number;

  @IsOptional()
  @IsBoolean()
  isBase?: boolean;
}

class EngineCommandDto {
  @IsIn(ENGINE_ACTIONS)
  action: EngineAction;

  /** `sms` — xodim buyruqni o'zi SMS bilan yubordi va shuni qayd etadi. */
  @IsOptional()
  @IsIn(ENGINE_CHANNELS)
  channel?: EngineChannel;

  /** Bloklashda majburiy (tekshiruv servisda — sabab kodi bilan). */
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string | null;

  /** Sekin yurayotgan mashinani bloklashga ATAYLAB rozilik. */
  @IsOptional()
  @IsBoolean()
  confirmMoving?: boolean;
}

class ReportQueryDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month: string;
}

class HistoryQueryDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date: string;
}

/** Xaritani ko'radiganlar — haydovchi xaritasi bilan bir xil. */
const VIEWER_ROLES = [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR];

@ApiTags('Mashina kuzatuvi')
@Controller('vehicle-tracking')
export class VehicleTrackingWebhookController {
  constructor(private readonly vehicles: VehicleTrackingService) {}

  /**
   * Traccar «position forwarding» (JSON). Xodim sessiyasi yo'q — haqiqiyligi
   * umumiy sir bilan (`X-Tracker-Secret`, serverdagi `TRACKER_SECRET`).
   * Traccar odatda ichki tarmoqdan (`http://backend:3000`) uradi. Throttle
   * yo'q: o'nlab tracker har 10–30 soniyada bitta manzildan keladi.
   */
  @Public()
  @SkipThrottle()
  @Post('traccar')
  @HttpCode(200)
  traccar(
    @Body() body: TraccarForward,
    @Headers('x-tracker-secret') secret?: string,
  ) {
    this.vehicles.assertTraccarSecret(secret);
    return this.vehicles.ingestTraccar(body);
  }

  /** Traccar «event forwarding» — signallar va oflayn/onlayn (o'sha sir bilan). */
  @Public()
  @SkipThrottle()
  @Post('traccar/event')
  @HttpCode(200)
  traccarEvent(
    @Body() body: TraccarEventForward,
    @Headers('x-tracker-secret') secret?: string,
  ) {
    this.vehicles.assertTraccarSecret(secret);
    return this.vehicles.ingestTraccarEvent(body);
  }
}

@ApiTags('Mashina kuzatuvi')
@ApiBearerAuth()
@Controller('vehicles')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class VehiclesController {
  constructor(
    private readonly vehicles: VehicleTrackingService,
    private readonly reports: VehicleReportService,
    private readonly engine: VehicleEngineService,
    private readonly visits: OrderVisitService,
    private readonly zones: VehicleZoneService,
  ) {}

  /** Hududlar (geozona) — xaritada chiziladi; «Sex» sex nuqtasidan o'zi. */
  @Get('zones')
  @Roles(...VIEWER_ROLES)
  @ApiOperation({ summary: 'Hududlar (geozona): sex, baza va boshqa joylar' })
  listZones() {
    return this.zones.list();
  }

  @Post('zones')
  @RequiresAction(COMPANY_ACTIONS.VEHICLE_MANAGE)
  createZone(@Body() dto: ZoneDto) {
    return this.zones.create(dto);
  }

  @Patch('zones/:zoneId')
  @RequiresAction(COMPANY_ACTIONS.VEHICLE_MANAGE)
  updateZone(@Param('zoneId', ParseUUIDPipe) zoneId: string, @Body() dto: ZoneDto) {
    return this.zones.update(zoneId, dto);
  }

  @Delete('zones/:zoneId')
  @RequiresAction(COMPANY_ACTIONS.VEHICLE_MANAGE)
  removeZone(@Param('zoneId', ParseUUIDPipe) zoneId: string) {
    return this.zones.remove(zoneId);
  }

  /**
   * Buyurtma bo'yicha haydovchi tashrifi: yetib keldi / ketdi, «oldim»
   * paytidagi masofa, «Joy mos emas» belgisi, mijoz joyi taklifi. Dalil —
   * logistikani ko'radiganlarga (haydovchining o'ziga emas).
   */
  @Get('visits/order/:orderId')
  @Roles(...VIEWER_ROLES)
  @ApiOperation({ summary: 'Buyurtma bo‘yicha haydovchining mijozga tashrifi' })
  orderVisits(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.visits.forOrder(orderId);
  }

  @Get()
  @Roles(...VIEWER_ROLES)
  @ApiOperation({ summary: 'Mashinalar va trackerlari' })
  list(@Query() query: ListQueryDto) {
    return this.vehicles.list(Boolean(query.archived));
  }

  /** Haydovchi: hozirgi mashinam, savol berilsinmi, ro'yxat. */
  @Get('mine')
  @Roles(UserRole.DRIVER)
  mine(@CurrentUser() user: AuthUser) {
    return this.vehicles.mine(user.userId);
  }

  /** Haydovchi: «Bugun shu mashinadaman» (`null` — mashinasiz). */
  @Post('mine')
  @Roles(UserRole.DRIVER)
  pickMine(@CurrentUser() user: AuthUser, @Body() dto: PickVehicleDto) {
    return this.vehicles.pickMine(user.userId, dto.vehicleId ?? null);
  }

  /** Haydovchi: «Mashinani topshirdim». */
  @Post('mine/release')
  @Roles(UserRole.DRIVER)
  releaseMine(@CurrentUser() user: AuthUser) {
    return this.vehicles.releaseMine(user.userId);
  }

  @Get('setup')
  @RequiresAction(COMPANY_ACTIONS.VEHICLE_MANAGE)
  @ApiOperation({ summary: 'Tracker ulanadigan server manzili (SMS buyrug‘i uchun)' })
  setup() {
    return this.vehicles.setup();
  }

  @Get('report')
  @Roles(...VIEWER_ROLES)
  @ApiOperation({ summary: 'Oylik hisobot: mashina va haydovchi bo‘yicha km, vaqt, qoida buzilishlari' })
  report(@Query() q: ReportQueryDto) {
    return this.reports.report(q.month);
  }

  @Get('settings')
  @RequiresAction(COMPANY_ACTIONS.VEHICLE_MANAGE)
  @ApiOperation({ summary: 'Mashina qoidalari: ish vaqti va tezlik chegarasi' })
  settings() {
    return this.vehicles.settings();
  }

  @Put('settings')
  @RequiresAction(COMPANY_ACTIONS.VEHICLE_MANAGE)
  saveSettings(@Body() dto: VehicleRulesDto) {
    return this.vehicles.saveSettings(dto);
  }

  @Post()
  @RequiresAction(COMPANY_ACTIONS.VEHICLE_MANAGE)
  create(@Body() dto: VehicleDto, @CurrentUser() user: AuthUser) {
    return this.vehicles.create(dto, user.userId);
  }

  @Patch(':id')
  @RequiresAction(COMPANY_ACTIONS.VEHICLE_MANAGE)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VehicleDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.vehicles.update(id, dto, user.userId);
  }

  /** Haydovchini almashtirish — «Mashinalarni boshqarish» huquqi. */
  @Post(':id/driver')
  @RequiresAction(COMPANY_ACTIONS.VEHICLE_MANAGE)
  @ApiOperation({ summary: 'Mashinani boshqa haydovchiga berish (jurnalga yoziladi)' })
  assignDriver(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignDriverDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.vehicles.assignDriver(id, dto.driverId ?? null, user.userId);
  }

  /**
   * Dvigatelni masofadan bloklash / yoqish — ALOHIDA huquq
   * (`VEHICLE_ENGINE_CONTROL`, default faqat rahbar). Mashina turganini,
   * tracker ulanganini va sababni server tekshiradi.
   */
  @Post(':id/engine')
  @RequiresAction(COMPANY_ACTIONS.VEHICLE_ENGINE_CONTROL)
  @ApiOperation({ summary: 'Dvigatelni bloklash yoki qayta yoqish (jurnalga yoziladi)' })
  engineCommand(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EngineCommandDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.engine.command(
      id,
      {
        action: dto.action,
        channel: dto.channel ?? 'gprs',
        reason: dto.reason ?? null,
        confirmMoving: dto.confirmMoving,
      },
      user.userId,
    );
  }

  /** O'chirish YO'Q — arxiv: yo'l va haydovchilar tarixi qoladi. */
  @Post(':id/archive')
  @RequiresAction(COMPANY_ACTIONS.VEHICLE_MANAGE)
  @ApiOperation({ summary: 'Mashinani arxivga o‘tkazish (sotildi, ishdan chiqdi)' })
  archive(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.vehicles.archive(id, user.userId);
  }

  @Post(':id/restore')
  @RequiresAction(COMPANY_ACTIONS.VEHICLE_MANAGE)
  @ApiOperation({ summary: 'Mashinani arxivdan qaytarish' })
  restore(@Param('id', ParseUUIDPipe) id: string) {
    return this.vehicles.restore(id);
  }

  @Get(':id/history')
  @Roles(...VIEWER_ROLES)
  @ApiOperation({ summary: 'Mashinaning bir kunlik yo‘li' })
  history(@Param('id', ParseUUIDPipe) id: string, @Query() query: HistoryQueryDto) {
    return this.vehicles.history(id, query.date);
  }
}
