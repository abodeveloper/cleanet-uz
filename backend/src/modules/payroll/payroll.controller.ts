import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  PayrollPeriodQueryDto,
  RecordEmployeePaymentDto,
  RecordPayrollAdjustmentDto,
  UpdateCompensationPlanDto,
  UpdateEmployeePaymentDto,
  UpdatePayrollSettingsDto,
  UpdateServiceRatesDto,
  VoidPayrollDto,
} from './dto/payroll.dto';
import { PayrollService } from './payroll.service';
import { RequiresAction } from '../../common/decorators/requires-action.decorator';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';

@ApiTags('Ish haqi')
@ApiBearerAuth()
@Controller('payroll')
@UseGuards(RolesGuard, ActionPermissionGuard)
export class PayrollController {
  constructor(private readonly payrollService: PayrollService) { }

  @Get('settings')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Ish haqi sozlamalari' })
  getSettings() {
    return this.payrollService.getSettings();
  }

  @Put('settings')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Ish haqi sozlamalarini yangilash' })
  updateSettings(@Body() dto: UpdatePayrollSettingsDto) {
    return this.payrollService.updateSettings(dto);
  }

  @Get('service-rates')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Xizmat bo‘yicha ishchi tariflari' })
  getServiceRates() {
    return this.payrollService.getServiceRates();
  }

  @Put('service-rates')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Xizmat tariflarini birdan saqlash' })
  updateServiceRates(@Body() dto: UpdateServiceRatesDto) {
    return this.payrollService.updateServiceRates(dto);
  }

  @Get('plans/:workerId')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Xodim kompensatsiya rejasi' })
  getPlan(@Param('workerId') workerId: string) {
    return this.payrollService.getCompensationPlan(workerId);
  }

  @Get('plans/:workerId/base-rates')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({
    summary: "Xodimning asosiy tarif tarixi (oklad/kunlik)",
  })
  baseRates(@Param('workerId') workerId: string) {
    return this.payrollService.getBaseRateHistory(workerId);
  }

  @Put('plans/:workerId')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Xodim kompensatsiya rejasini yangilash' })
  updatePlan(
    @Param('workerId') workerId: string,
    @Body() dto: UpdateCompensationPlanDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.updateCompensationPlan(workerId, dto, user);
  }

  @Get('preview')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Davr bo'yicha oldindan hisoblash (to'lanmagan)" })
  preview(@Query() query: PayrollPeriodQueryDto) {
    return this.payrollService.preview(
      query.from,
      query.to,
      query.workerId,
      query.payGroup,
    );
  }

  @Get('workers/:workerId/breakdown')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({
    summary: 'Xodim pul tafsiloti (baza, jarima manbasi, avans…)',
  })
  workerBreakdown(
    @Param('workerId') workerId: string,
    @Query() query: PayrollPeriodQueryDto,
  ) {
    // Default: davrdagi to'liq haq. Yopish preview uchun includePaid=false.
    const includePaid = query.includePaid !== false;
    return this.payrollService.getWorkerPayBreakdown(
      workerId,
      query.from,
      query.to,
      includePaid,
    );
  }

  @Get('workers/:workerId/activity-days')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({
    summary:
      'Xodim ish qayd etilgan kunlari (kalendar/jadval — davomat emas)',
  })
  workerActivityDays(
    @Param('workerId') workerId: string,
    @Query() query: PayrollPeriodQueryDto,
  ) {
    return this.payrollService.getWorkerActivityDays(
      workerId,
      query.from,
      query.to,
    );
  }

  @Post('finalize')
  // Kim yopishi KORXONA sozlamasidan: kichik sexda kassirning o'zi
  // yopadi, kattarog'ida rahbar. Default — faqat rahbar.
  @RequiresAction(COMPANY_ACTIONS.PAYROLL_CLOSE)
  @ApiOperation({
    summary: 'Oylikni yopish — davr yoki yakka xodim (xarajat yaraladi)',
  })
  finalize(
    @Query() query: PayrollPeriodQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.finalize(
      query.from,
      query.to,
      user,
      query.workerId,
      query.payGroup,
    );
  }

  // Bekor qilish ATAYLAB rahbarda qoladi: yopish — odatiy ish, bekor
  // qilish esa moliyaviy yozuvni orqaga qaytarish (nazorat amali).
  @Post(':id/void')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Yopilgan oylikni audit bilan bekor qilish' })
  voidPayroll(
    @Param('id') id: string,
    @Body() dto: VoidPayrollDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.voidPayroll(id, dto.reason, user);
  }

  @Get('me/plan')
  @Roles(
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
    UserRole.DRIVER,
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.CASHIER,
  )
  @ApiOperation({ summary: "Xodimning o'z kompensatsiya rejasi (tariflar)" })
  myPlan(@CurrentUser() user: AuthUser) {
    return this.payrollService.getCompensationPlan(user.userId);
  }

  @Get('me/summary')
  @Roles(
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
    UserRole.DRIVER,
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.CASHIER,
  )
  @ApiOperation({ summary: "Xodimning o'z statistikasi (dashboard)" })
  mySummary(
    @Query() query: PayrollPeriodQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.getWorkerSelfSummary(user, query.from, query.to);
  }

  @Get('me/breakdown')
  @Roles(
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
    UserRole.DRIVER,
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.CASHIER,
  )
  @ApiOperation({
    summary: "Xodimning o'z ish haqi tafsiloti (faqat current user)",
  })
  myBreakdown(
    @Query() query: PayrollPeriodQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    const includePaid = query.includePaid !== false;
    return this.payrollService.getWorkerPayBreakdown(
      user.userId,
      query.from,
      query.to,
      includePaid,
    );
  }

  @Get('me/account')
  @Roles(
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
    UserRole.DRIVER,
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.CASHIER,
  )
  @ApiOperation({ summary: "Xodimning o'z hisobi (faqat current user)" })
  myAccount(@CurrentUser() user: AuthUser) {
    return this.payrollService.getAccount(user.userId);
  }

  @Get('me/penalties')
  @Roles(
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
    UserRole.DRIVER,
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.CASHIER,
  )
  @ApiOperation({
    summary:
      "Xodimning barcha jarimalari (kechish, qayta yuvish, qo‘lda) — faqat current user",
  })
  myPenalties(@CurrentUser() user: AuthUser) {
    return this.payrollService.getMyPenalties(user.userId);
  }

  @Get('accounts')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Xodim hisoblari: hisoblangan − berilgan = qoldiq' })
  getAccounts() {
    return this.payrollService.getAccounts();
  }

  // «Bugun kimga to'lash kerak» — ro'yxatni RITM tuzadi, yopish emas.
  // Shuning uchun u yopish huquqiga bog'lanmagan: pul berish kassirning
  // odatiy ishi, davrni muhrlash esa alohida amal (`PAYROLL_CLOSE`).
  @Get('payday')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Bugun to'lanadigan xodimlar (to'lov ritmi bo'yicha)" })
  payday(@Query('date') date?: string) {
    return this.payrollService.getPayday(date);
  }

  @Get('accounts/:workerId')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Bitta xodim hisobi tafsiloti' })
  getAccount(@Param('workerId') workerId: string) {
    return this.payrollService.getAccount(workerId);
  }

  @Get('accounts/:workerId/penalties')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({
    summary:
      'Xodim jarimalari (kechish, qayta yuvish, qo‘lda, Click) — hisob tafsiloti',
  })
  getAccountPenalties(@Param('workerId') workerId: string) {
    return this.payrollService.getMyPenalties(workerId);
  }

  @Post('payments')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Xodimga avans/to'lov yozish" })
  recordPayment(
    @Body() dto: RecordEmployeePaymentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.recordPayment(dto, user);
  }

  @Post('adjustments')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Istalgan paytda bonus yoki jarima yozish' })
  recordAdjustment(
    @Body() dto: RecordPayrollAdjustmentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.recordAdjustment(dto, user);
  }

  @Delete('adjustments/:id')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Bonus/jarima yozuvini o'chirish" })
  deleteAdjustment(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.payrollService.deleteAdjustment(id, user);
  }

  @Patch('payments/:id')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "To'lov yozuvini tahrirlash" })
  updatePayment(
    @Param('id') id: string,
    @Body() dto: UpdateEmployeePaymentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.updatePayment(id, dto, user);
  }

  @Delete('payments/:id')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "To'lov yozuvini o'chirish" })
  deletePayment(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.payrollService.deletePayment(id, user);
  }

  @Get()
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Yopilgan oyliklar ro'yxati" })
  list() {
    return this.payrollService.list();
  }

  @Get(':id')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Oylik tafsiloti' })
  getOne(@Param('id') id: string) {
    return this.payrollService.getOne(id);
  }
}
