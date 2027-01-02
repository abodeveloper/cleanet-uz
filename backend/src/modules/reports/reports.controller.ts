import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import { DateRangeQueryDto } from '../../common/dto/date-range-query.dto';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  IncomeQueryDto,
  WaiversQueryDto,
} from './dto/finance-report-query.dto';
import { ReportsQueryDto } from './dto/reports-query.dto';
import { CashCloseHistoryQueryDto, CashCloseQueryDto } from './dto/cash-close-query.dto';
import { SaveCashCloseDto } from './dto/save-cash-close.dto';
import {
  OnePerRequest,
  SerialWritesInterceptor,
} from '../../common/concurrency/serial-writes.interceptor';
import { CashCloseService } from './cash-close.service';
import { PlaceStatementService } from './place-statement.service';
import { EncashmentDto } from './dto/encashment.dto';
import { FinancialAuditQueryDto } from './dto/financial-audit-query.dto';
import { WorkforceLinesQueryDto } from './dto/workforce-lines-query.dto';
import { OperatorDayOrdersQueryDto } from './dto/operator-day-orders-query.dto';
import { ReportsService } from './reports.service';
import { companyMoneyHidden, withoutCompanyMoney } from './company-money-visibility';
import { stripStaffPay } from './staff-pay-visibility';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';

@ApiTags('Hisobotlar')
@ApiBearerAuth()
@Controller('reports')
@UseGuards(RolesGuard)
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly cashClose: CashCloseService,
    private readonly placeStatement: PlaceStatementService,
    private readonly permissions: CompanyPermissionsService,
  ) {}

  /** «Xodimlar maoshini ko'rish» o'chiq menejerdan maosh yashiriladi. */
  private async staffPayHidden(user: AuthUser): Promise<boolean> {
    if (user.role !== UserRole.MANAGER) return false;
    return !(await this.permissions.can(
      user.companyId!,
      user.userId,
      user.role,
      COMPANY_ACTIONS.MANAGER_STAFF_PAY,
    ));
  }

  private async withStaffPay<T>(user: AuthUser, data: Promise<T>): Promise<T> {
    const [result, hidden] = await Promise.all([data, this.staffPayHidden(user)]);
    return hidden ? stripStaffPay(result) : result;
  }

  /** Tushum, foyda, qarz — menejerga chiqmaydi (`company-money-visibility`). */
  private async withCompanyMoney<T extends object>(user: AuthUser, data: Promise<T>): Promise<T> {
    const result = await data;
    return companyMoneyHidden(user.role) ? withoutCompanyMoney(result) : result;
  }

  @Get('dashboard')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR, UserRole.CASHIER)
  @ApiOperation({ summary: 'Bosh sahifa statistikasi' })
  getDashboard(@CurrentUser() user: AuthUser) {
    return this.withCompanyMoney(user, this.reportsService.getDashboard());
  }

  @Get('finance/summary')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Moliya jamlanmasi: kirim, kechilgan, qarz' })
  getFinanceSummary() {
    return this.reportsService.getFinanceSummary();
  }

  @Get('finance/income')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Kirim: mijozlardan kelgan to'lovlar" })
  getIncome(@Query() query: IncomeQueryDto) {
    return this.reportsService.getIncome(query);
  }

  @Get('finance/income/recorders')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Kirimni kiritgan xodimlar ro'yxati (filtr uchun)" })
  getIncomeRecorders() {
    return this.reportsService.getIncomeRecorders();
  }

  @Get('finance/waivers/charts')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({
    summary: 'Kechilgan summalar: tur va oy bo‘yicha grafik ma’lumotlari',
  })
  getWaiverCharts(@Query() query: WaiversQueryDto) {
    return this.reportsService.getWaiverCharts(query);
  }

  @Get('finance/waivers/performers')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Kechishni bajargan xodimlar (filtr uchun)' })
  getWaiverPerformers() {
    return this.reportsService.getWaiverPerformers();
  }

  @Get('finance/waivers')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Kechilgan summalar ro'yxati" })
  getWaivers(@Query() query: WaiversQueryDto) {
    return this.reportsService.getWaivers(query);
  }

  @Get('losses')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary:
      'Topilmagan buyumlar: mijozga tovon, xodim jarimasi va sof zarar',
  })
  getLosses(@Query() query: DateRangeQueryDto) {
    return this.reportsService.getLosses(query);
  }

  @Get('finance/cash-close')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({
    summary:
      'Kunlik kassa yopilishi: kirim (usul), chiqim, xodimga berilgan, kutilayotgan naqd',
  })
  getCashClose(@Query() query: CashCloseQueryDto, @CurrentUser() user: AuthUser) {
    return this.cashClose.get(query, user);
  }

  @Get('finance/cash-close/history')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({
    summary: 'Yopishlar tarixi: har kun × kassa — farq, kim yopdi, undirilgan jarima, yopilmagan kunlar',
  })
  getCashCloseHistory(@Query() query: CashCloseHistoryQueryDto, @CurrentUser() user: AuthUser) {
    return this.cashClose.history(query, user);
  }

  @Get('finance/places/:id/statement')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({
    summary: 'Kassa tarixi: qoldiqni tashkil qilgan harakatlar (kim, nima, qancha)',
  })
  getPlaceStatement(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.placeStatement.get(id, query, user);
  }

  @Put('finance/cash-close')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({
    summary: 'Sanab topilgan naqdni saqlash yoki kunni yopish',
  })
  saveCashClose(@Body() dto: SaveCashCloseDto, @CurrentUser() user: AuthUser) {
    return this.cashClose.save(dto, user);
  }

  @Get('finance/audit')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: "Moliyaviy audit jurnali (tahrir/o'chirish/refund izlari)",
  })
  getFinancialAudit(@Query() query: FinancialAuditQueryDto) {
    return this.reportsService.getFinancialAudit(query);
  }

  @Post('finance/cash-close/encashment')
  @UseInterceptors(SerialWritesInterceptor)
  @OnePerRequest()
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({
    summary: "Inkassatsiya: kassadan naqdni bank/seyfga o'tkazish",
  })
  async recordEncashment(@Body() dto: EncashmentDto, @CurrentUser() user: AuthUser) {
    await this.reportsService.recordEncashment(dto, user);
    return this.cashClose.get({}, user);
  }

  @Post('finance/cash-close/:date/reopen')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Yopilgan kunni qayta ochish (admin)' })
  reopenCashClose(
    @Param('date') date: string,
    @Query('placeId') placeId: string | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.cashClose.reopen(date, placeId || undefined, user);
  }

  // ─── Analitika ────────────────────────────────────────────────

  @Get('overview')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: "Biznes sharhi: KPI + o'sish + trend" })
  async getOverview(
    @Query() query: ReportsQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    const [result, hidden] = await Promise.all([
      this.withCompanyMoney(user, this.reportsService.getOverview(query)),
      this.staffPayHidden(user),
    ]);
    return hidden ? { ...result, topWorkers: [] } : result;
  }

  @Get('orders')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({
    summary: 'Buyurtmalar tahlili: holat, bekor, rewash, yetkazish',
  })
  getOrdersReport(
    @Query() query: ReportsQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.withCompanyMoney(
      user,
      this.reportsService.getOrdersReport(query),
    );
  }

  @Get('services')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: 'Xizmatlar tahlili: hajm, daromad, ulush, rewash' })
  getServicesReport(@Query() query: ReportsQueryDto, @CurrentUser() user: AuthUser) {
    return this.withCompanyMoney(user, this.reportsService.getServicesReport(query));
  }

  @Get('lead-funnel')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({
    summary: 'Murojaatlar voronkasi: manba, natija, sabab, javob tezligi',
  })
  getLeadFunnel(@Query() query: ReportsQueryDto) {
    return this.reportsService.getLeadFunnel(query);
  }

  @Get('lead-results')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({
    summary: '«Mijozlar → Natijalar»: voronka, kanallar, tezlik, operatorlar, qaytish, baho',
  })
  getLeadResults(@Query() query: ReportsQueryDto, @CurrentUser() user: AuthUser) {
    return this.withCompanyMoney(user, this.reportsService.getLeadResults(query));
  }

  @Get('lead-results/operator/:userId')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({ summary: '«Natijalar» → bitta operatorning natijasi' })
  getLeadOperatorResults(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Query() query: ReportsQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.withCompanyMoney(
      user,
      this.reportsService.getLeadOperatorResults(userId, query),
    );
  }

  @Get('customers')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER)
  @ApiOperation({
    summary: 'Mijozlar & sifat: akvizitsiya, top, qarz, qoniqish',
  })
  getCustomersReport(@Query() query: ReportsQueryDto, @CurrentUser() user: AuthUser) {
    return this.withCompanyMoney(user, this.reportsService.getCustomersReport(query));
  }

  @Get('me/lead-results')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER)
  @ApiOperation({
    summary: "«Natijalarim» → operatorning o'z murojaatlari (faqat current user)",
  })
  getMyLeadResults(
    @Query() query: DateRangeQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reportsService.getMyLeadResults(user.userId, query);
  }

  @Get('me/workforce')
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
    summary: "Xodimning o'z ish/KPI hisoboti (faqat current user)",
  })
  getMyWorkforce(
    @Query() query: DateRangeQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reportsService.getWorkforceDetail(user.userId, query);
  }

  @Get('me/workforce/lines')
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
    summary: "O'z ishi: kun/xizmat bo'yicha buyurtma qatorlari (modal)",
  })
  getMyWorkforceLines(
    @Query() query: WorkforceLinesQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reportsService.getWorkforceWorkLines(user.userId, query);
  }

  @Get('me/workforce/orders')
  @Roles(UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: 'Operator: kunlik ochilgan buyurtmalar (modal)',
  })
  getMyOperatorDayOrders(
    @Query() query: OperatorDayOrdersQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reportsService.getOperatorDayOrders(user.userId, query);
  }

  @Get('me/workforce/trips')
  @Roles(UserRole.DRIVER, UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: 'Haydovchi: kunlik reyslar — olib kelish / yetkazish (modal)',
  })
  getMyDriverDayTrips(
    @Query() query: OperatorDayOrdersQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reportsService.getDriverDayTrips(user.userId, query);
  }

  @Get('workforce')
  // Kassir xodimga pul beradi — «nima uchun shuncha?» degan savolga
  // javob shu hisobotda. Yangi ma'lumot ochilmaydi: summalar allaqachon
  // «Xodim hisoblari»da ko'rinadi.
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Xodimlar: ish, rewash, haq (leaderboard)' })
  getWorkforce(
    @Query() query: ReportsQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.withStaffPay(
      user,
      this.withCompanyMoney(user, this.reportsService.getWorkforce(query)),
    );
  }

  @Get('workforce/:workerId/lines')
  // Ro'yxatni ochgan rol tafsilotni ham ocha olishi kerak — ilgari
  // menejer ro'yxatni ko'rar, qatorga bosganda esa 403 olardi.
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({
    summary: "Xodim: kun/xizmat bo'yicha buyurtma qatorlari (modal)",
  })
  getWorkforceLines(
    @Param('workerId') workerId: string,
    @Query() query: WorkforceLinesQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.withStaffPay(
      user,
      this.reportsService.getWorkforceWorkLines(workerId, query),
    );
  }

  @Get('workforce/:workerId/orders')
  // Ro'yxatni ochgan rol tafsilotni ham ocha olishi kerak — ilgari
  // menejer ro'yxatni ko'rar, qatorga bosganda esa 403 olardi.
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({
    summary: 'Operator: kunlik ochilgan buyurtmalar (modal)',
  })
  getOperatorDayOrders(
    @Param('workerId') workerId: string,
    @Query() query: OperatorDayOrdersQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.withStaffPay(
      user,
      this.reportsService.getOperatorDayOrders(workerId, query),
    );
  }

  @Get('workforce/:workerId/trips')
  // Ro'yxatni ochgan rol tafsilotni ham ocha olishi kerak — ilgari
  // menejer ro'yxatni ko'rar, qatorga bosganda esa 403 olardi.
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({
    summary: 'Haydovchi: kunlik reyslar (modal)',
  })
  getDriverDayTrips(
    @Param('workerId') workerId: string,
    @Query() query: OperatorDayOrdersQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.withStaffPay(
      user,
      this.reportsService.getDriverDayTrips(workerId, query),
    );
  }

  @Get('workforce/:workerId')
  // Ro'yxatni ochgan rol tafsilotni ham ocha olishi kerak — ilgari
  // menejer ro'yxatni ko'rar, qatorga bosganda esa 403 olardi.
  @Roles(UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Bitta xodim tafsiloti' })
  getWorkforceDetail(
    @Param('workerId') workerId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.withStaffPay(
      user,
      this.withCompanyMoney(
        user,
        this.reportsService.getWorkforceDetail(workerId, query),
      ),
    );
  }

  @Get('finance/pnl')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Foyda-zarar (P&L): daromad − xarajat = foyda' })
  getPnl(@Query() query: ReportsQueryDto) {
    return this.reportsService.getPnl(query);
  }

  @Get('finance/cash-flow')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: "Sof naqd-oqim (cash-basis): pul hisoblari bo'yicha kirim/chiqim",
  })
  getCashFlow(@Query() query: DateRangeQueryDto) {
    return this.reportsService.getCashFlow(query);
  }
}
