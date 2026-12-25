import {
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  CheckOrderPromoDto,
  CompleteFollowUpDto,
  CompleteQualityCallDto,
  CancelFollowUpDto,
  FollowUpsHistoryQueryDto,
  FollowUpsQueueQueryDto,
  CustomerCallLogsQueryDto,
  HandleOperatorCallDto,
  RescheduleFollowUpDto,
} from './dto/follow-up.dto';
import { FollowUpsService } from './follow-ups.service';
import { CustomerCallLogsService } from './customer-call-logs.service';
import { ManagerGate } from '../../common/decorators/requires-action.decorator';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';

@ApiTags("Qo'ng'iroqlar")
@ApiBearerAuth()
@Controller('follow-ups')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class FollowUpsController {
  constructor(
    private readonly followUpsService: FollowUpsService,
    private readonly callLogsService: CustomerCallLogsService,
  ) {}

  @Get('operators')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Qo'ng'iroq yozish huquqiga ega foydalanuvchilar" })
  getCallHandlers() {
    return this.callLogsService.getCallHandlers();
  }

  @Get('logs')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Barcha qo'ng'iroqlar jurnali" })
  getAllCallLogs(@Query() query: CustomerCallLogsQueryDto) {
    return this.callLogsService.findAll(query);
  }

  @Get('customer/:customerId/logs')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Mijoz qo'ng'iroqlar tarixi" })
  getCustomerCallLogs(
    @Param('customerId') customerId: string,
    @Query() query: CustomerCallLogsQueryDto,
  ) {
    return this.callLogsService.findByCustomer(customerId, query);
  }

  @Get('queue')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Operator qayta qo'ng'iroqlar navbati" })
  getQueue(@Query() query: FollowUpsQueueQueryDto) {
    return this.followUpsService.getQueue(query);
  }

  @Get('history')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Amalga oshirilgan qayta qo'ng'iroqlar" })
  getHistory(@Query() query: FollowUpsHistoryQueryDto) {
    return this.followUpsService.getHistory(query);
  }

  @Get('quality/stats')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Sifat nazorati statistikasi (navbat + mamnunlik)' })
  getQualityStats() {
    return this.followUpsService.getQualityStats();
  }

  @Get('customer/:customerId/pending-sales')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: "Mijozning ochiq sotuv qayta qo'ng'irog'i",
  })
  getPendingSalesForCustomer(@Param('customerId') customerId: string) {
    return this.followUpsService.getPendingSalesForCustomer(customerId);
  }

  /** Operator kodni SAQLASHDAN OLDIN tekshiradi — ruxsat forma bilan bir xil. */
  @Post('check-promo')
  @HttpCode(200)
  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Promokod shu mijozga yaraydimi' })
  checkPromo(@Body() dto: CheckOrderPromoDto) {
    return this.followUpsService.checkPromo(dto.code, dto.customerId ?? null);
  }

  @Post('handle-call')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: "Qo'ng'iroqni qayd etish (buyurtma / qayta qo'ng'iroq / rad)",
  })
  handleCall(
    @Body() dto: HandleOperatorCallDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.followUpsService.handleOperatorCall(dto, user);
  }

  @Patch(':id/complete')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  complete(
    @Param('id') id: string,
    @Body() dto: CompleteFollowUpDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.followUpsService.complete(id, dto, user.userId);
  }

  @Patch(':id/complete-quality')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Sifat baholash qo'ng'irog'ini yakunlash" })
  completeQuality(
    @Param('id') id: string,
    @Body() dto: CompleteQualityCallDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.followUpsService.completeQuality(id, dto, user.userId);
  }

  @Patch(':id/cancel')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  cancel(
    @Param('id') id: string,
    @Body() dto: CancelFollowUpDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.followUpsService.cancel(id, dto, user.userId);
  }

  @Patch(':id/reschedule')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_CUSTOMERS)
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  reschedule(
    @Param('id') id: string,
    @Body() dto: RescheduleFollowUpDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.followUpsService.reschedule(id, dto, user.userId);
  }
}
