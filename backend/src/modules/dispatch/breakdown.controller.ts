import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  ManagerGate,
  RequiresAction,
} from '../../common/decorators/requires-action.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import {
  VEHICLE_FAULT_DECISIONS,
  VEHICLE_FAULT_KINDS,
  type VehicleFaultDecision,
  type VehicleFaultKind,
} from '../../entities/vehicle-fault.entity';
import { BreakdownService } from './breakdown.service';

class ReportFaultDto {
  @IsIn(VEHICLE_FAULT_KINDS)
  kind: VehicleFaultKind;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string | null;

  @IsOptional()
  @IsLatitude()
  lat?: number | null;

  @IsOptional()
  @IsLongitude()
  lng?: number | null;
}

class TakeCargoDto {
  /** Olinganlari; ro'yxatda yo'q buyurtma eski mashinada qoladi. */
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  orderIds: string[];
}

class AssignCargoDto {
  @IsUUID()
  toDriverId: string;
}

class DecideFaultDto {
  @IsIn(VEHICLE_FAULT_DECISIONS)
  decision: VehicleFaultDecision;
}

const DISPATCHERS = [
  UserRole.OPERATOR,
  UserRole.MANAGER,
  UserRole.COMPANY_ADMIN,
];

/** «Mashina buzildi»: haydovchi aytadi, ofis va mashina uchun javobgar hal qiladi. */
@ApiTags('Breakdown')
@ApiBearerAuth()
@UseGuards(RolesGuard, ActionPermissionGuard)
@Controller('dispatch/breakdowns')
export class BreakdownController {
  constructor(private readonly breakdowns: BreakdownService) {}

  @Get('me')
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary: 'Mening nosozligim va hamkasbimdan olishim kerak gilamlar',
  })
  mine(@CurrentUser() user: AuthUser) {
    return this.breakdowns.mine(user);
  }

  @Post()
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: '«Mashina buzildi»' })
  report(@Body() dto: ReportFaultDto, @CurrentUser() user: AuthUser) {
    return this.breakdowns.report(user, dto);
  }

  @Post(':id/start')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Oluvchi yo‘lga chiqdi' })
  start(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.breakdowns.start(user, id);
  }

  @Post(':id/take')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: '«Oldim» — gilamlar oluvchiga o‘tadi' })
  take(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TakeCargoDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.breakdowns.take(user, id, dto.orderIds);
  }

  @Post(':id/fixed-by-driver')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: '«Mashina tuzaldi» — nosozlikni yozgan haydovchi' })
  fixedByDriver(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.breakdowns.fix(user, id, false);
  }

  @Post(':id/cargo')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
  @Roles(...DISPATCHERS)
  @ApiOperation({ summary: 'Mashinadagi gilamlarni kim olishi' })
  assignCargo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignCargoDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.breakdowns.assignCargo(user, id, dto.toDriverId);
  }

  @Post(':id/desk-closed')
  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
  @Roles(...DISPATCHERS)
  @ApiOperation({ summary: 'Hamma mijozga yangi vaqt berildi' })
  closeDesk(@Param('id', ParseUUIDPipe) id: string) {
    return this.breakdowns.closeDesk(id);
  }

  @Post(':id/decision')
  @RequiresAction(COMPANY_ACTIONS.VEHICLE_MANAGE)
  @ApiOperation({ summary: 'Xavfli nosozlik: yurmasin yoki tsexga qaytsin' })
  decide(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideFaultDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.breakdowns.decide(user, id, dto.decision);
  }

  @Post(':id/fixed')
  @RequiresAction(COMPANY_ACTIONS.VEHICLE_MANAGE)
  @ApiOperation({ summary: '«Tuzaldi» — mashina yana olinadi' })
  fixed(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.breakdowns.fix(user, id, true);
  }
}
