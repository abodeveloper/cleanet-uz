import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsNumber, IsOptional, IsString, Matches, ValidateNested, IsIn } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { DRIVER_TRACK_MAX_BATCH } from './driver-tracking-rules';
import { DriverTrackingService } from './driver-tracking.service';
import { OrderVisitService } from './order-visit.service';

class TrackPointDto {
  @IsNumber()
  lat: number;

  @IsNumber()
  lng: number;

  @IsOptional()
  @IsNumber()
  accuracy?: number;

  @IsOptional()
  @IsNumber()
  speed?: number;

  @IsString()
  recordedAt: string;
}

class TrackBatchDto {
  @IsArray()
  @ArrayMaxSize(DRIVER_TRACK_MAX_BATCH)
  @ValidateNested({ each: true })
  @Type(() => TrackPointDto)
  points: TrackPointDto[];

  /** `web` — brauzerdan (sahifa ochiq paytda); yuborilmasa mobil ilova. */
  @IsOptional()
  @IsIn(['web'])
  source?: 'web';
}

/** «Yetib keldim» — telefon o'z joyini ham yuboradi (tracker bo'lmasa dalil). */
class ArrivedDto {
  @IsOptional()
  @IsNumber()
  lat?: number;

  @IsOptional()
  @IsNumber()
  lng?: number;

  @IsOptional()
  @IsNumber()
  accuracy?: number;
}

class HistoryQueryDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date: string;
}

/** Joyni kim ko'radi — buyurtma bilan ishlaydigan ofis rollari. */
const VIEWER_ROLES = [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR];

@ApiTags('Haydovchi kuzatuvi')
@ApiBearerAuth()
@Controller('driver-tracking')
@UseGuards(RolesGuard)
export class DriverTrackingController {
  constructor(
    private readonly tracking: DriverTrackingService,
    private readonly visits: OrderVisitService,
  ) {}

  @Post('orders/:orderId/arrived')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: '«Yetib keldim» — mijozga darhol xabar, joy dalil bo‘lib yoziladi' })
  arrived(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: ArrivedDto,
  ) {
    return this.visits.markArrived(orderId, user.userId, dto);
  }

  @Get('me/vehicle-position')
  @Roles(UserRole.DRIVER, UserRole.ON_SITE_WASHER)
  @ApiOperation({ summary: 'Mashina trackerining hozirgi joyi (yangi bo‘lsa)' })
  vehiclePosition(@CurrentUser() user: AuthUser) {
    return this.visits.trackerPosition(user.userId);
  }

  @Get('me')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Telefon: hozir joy yuborish kerakmi' })
  status(@CurrentUser() user: AuthUser) {
    return this.tracking.status(user.userId);
  }

  @Get('my-map')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary: 'Haydovchi o‘z xaritası: mashina GPS + buyurtma nuqtalari',
  })
  myMap(@CurrentUser() user: AuthUser) {
    return this.tracking.myMap(user.userId);
  }

  @Post('points')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Telefon: joy nuqtalarini yuborish (faqat yo‘lda yoziladi)' })
  ingest(@CurrentUser() user: AuthUser, @Body() dto: TrackBatchDto) {
    return this.tracking.ingest(user.userId, dto.points, dto.source ?? null);
  }

  @Get('live')
  @Roles(...VIEWER_ROLES)
  @ApiOperation({ summary: 'Haydovchilar jonli xaritasi' })
  live() {
    return this.tracking.live();
  }

  @Get('pool/:orderId/nearest')
  @Roles(...VIEWER_ROLES)
  @ApiOperation({ summary: 'Navbatdagi buyurtmaga eng yaqin bo‘sh haydovchilar (yo‘l bo‘ylab)' })
  nearestFree(@Param('orderId', ParseUUIDPipe) orderId: string) {
    return this.tracking.nearestFree(orderId);
  }

  @Get(':userId/history')
  @Roles(...VIEWER_ROLES)
  @ApiOperation({ summary: 'Haydovchining bir kunlik yo‘li' })
  history(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Query() query: HistoryQueryDto,
  ) {
    return this.tracking.history(userId, query.date);
  }
}
