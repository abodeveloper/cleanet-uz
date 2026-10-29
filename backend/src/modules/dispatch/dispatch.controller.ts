import { Body, Controller, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  DISPATCH_MAX_OPEN_LIMIT,
  DISPATCH_MODES,
  type RouteLeg,
} from '../../common/settings/dispatch-rules';
import {
  DriverReturnRequestDto,
  OrderTransferCreateDto,
} from '../orders/dto/order.dto';
import { OrderDispatchService } from './order-dispatch.service';
import { OrderTransferService } from './order-transfer.service';

class DispatchSettingsDto {
  @IsOptional()
  @IsIn(DISPATCH_MODES as unknown as string[])
  mode?: (typeof DISPATCH_MODES)[number];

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
  @Min(0)
  @Max(DISPATCH_MAX_OPEN_LIMIT)
  maxOpen?: number;
}

class ReturnRequestRejectDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

class LegQueryDto {
  @IsIn(['pickup', 'delivery'])
  leg: RouteLeg;
}

const DISPATCHERS = [UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN];

/**
 * Taqsimlash: usul sozlamasi, «kimga berish» tavsiyasi, haydovchining
 * qaytarish so'rovi va haydovchidan haydovchiga berish takliflari.
 */
@ApiTags('Dispatch')
@ApiBearerAuth()
@UseGuards(RolesGuard)
@Controller('dispatch')
export class DispatchController {
  constructor(
    private readonly dispatch: OrderDispatchService,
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

  @Get('orders/:id/suggestions')
  @Roles(...DISPATCHERS)
  @ApiOperation({ summary: 'Buyurtmani kimga berish qulay — tavsiya' })
  suggestions(@Param('id') id: string, @Query() q: LegQueryDto) {
    return this.dispatch.suggestions(id, q.leg);
  }

  @Post('orders/:id/return-request')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Dispetcher biriktirgan buyurtmani qaytarish so‘rovi' })
  returnRequest(
    @Param('id') id: string,
    @Body() dto: DriverReturnRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.dispatch.returnRequest(id, dto, user);
  }

  @Post('return-requests/:id/reject')
  @Roles(...DISPATCHERS)
  @ApiOperation({ summary: 'Qaytarish so‘rovini rad etish — buyurtma haydovchida qoladi' })
  rejectReturnRequest(
    @Param('id') id: string,
    @Body() dto: ReturnRequestRejectDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.dispatch.rejectReturnRequest(id, dto.note, user);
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
