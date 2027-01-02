import {
  Body,
  Controller,
  BadRequestException,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  OnePerRequest,
  SerialWritesInterceptor,
} from '../../common/concurrency/serial-writes.interceptor';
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
  AnswerPayReceiptDto,
  DecidePayReceiptDto,
  RejectSelfPayoutDto,
  CancelPayrollAdjustmentDto,
  UpdateCompensationPlanDto,
  UpdateEmployeePaymentDto,
  UpdatePayrollSettingsDto,
  UpdateServiceRatesDto,
} from './dto/payroll.dto';
import { PayrollService } from './payroll.service';
import { PayReceiptService } from './pay-receipt.service';
import { SelfPayoutService } from './self-payout.service';
import { PayRateChangeService } from './rate-change/pay-rate-change.service';
import { RewashOverviewService } from './rewash-overview.service';
import { RewashRuleService } from './rewash-rule.service';
import { TenantService } from '../../common/services/tenant.service';
import { SaveRewashRuleDto } from './dto/rewash-rule.dto';
import {
  PayRateChangeSource,
  PayRateChangeStatus,
} from '../../entities/pay-rate-change.entity';

@ApiTags('Ish haqi')
@ApiBearerAuth()
@Controller('payroll')
@UseGuards(RolesGuard)
@UseInterceptors(SerialWritesInterceptor)
export class PayrollController {
  constructor(
    private readonly payrollService: PayrollService,
    private readonly rateChanges: PayRateChangeService,
    private readonly rewashOverview: RewashOverviewService,
    private readonly rewashRules: RewashRuleService,
    private readonly tenant: TenantService,
    private readonly selfPayouts: SelfPayoutService,
    private readonly payReceipts: PayReceiptService,
  ) {}

  /**
   * «Qayta yuvish» sahifasi: oy bo'yicha qaytarishlar, xodimlardan ushlangan
   * summa (jarima + qaytarilgan haq) va limit holati. Rag'bat bilan bir xil
   * auditoriya — rahbar va kassir.
   */
  @Get('rewash')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Qayta yuvish — oylik ko‘rinish' })
  getRewashOverview(@Query('month') month?: string) {
    return this.rewashOverview.overview(month);
  }

  /**
   * Xodimning o'z holati: shu oydagi qaytishlar, limit, amaldagi qoida va
   * kelgusi o'zgarish — jarima tushishi mumkin bo'lgan har bir rolga.
   */
  @Get('rewash/me')
  @Roles(UserRole.WASHER, UserRole.PACKAGER, UserRole.ON_SITE_WASHER)
  getMyRewash(@CurrentUser() user: AuthUser, @Query('month') month?: string) {
    return this.rewashOverview.mine(user.userId, month);
  }

  /** Qayta yuvish qoidasi: amaldagi, kutilayotgan o'zgarish va tarix. */
  @Get('rewash/rule')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  getRewashRule() {
    return this.rewashRules.state(this.tenant.requireCompanyId());
  }

  /**
   * Yangi qoida. Yoqilgan qoidaning o'zgarishi KEYINGI OY boshidan kuchga
   * kiradi (bir oy — bitta qoida); o'chirish va o'chiqdan yoqish — darhol.
   */
  @Put('rewash/rule')
  @Roles(UserRole.COMPANY_ADMIN)
  saveRewashRule(@Body() dto: SaveRewashRuleDto, @CurrentUser() user: AuthUser) {
    return this.rewashRules.save(this.tenant.requireCompanyId(), dto, user);
  }

  @Delete('rewash/rule/pending')
  @Roles(UserRole.COMPANY_ADMIN)
  cancelPendingRewashRule(@CurrentUser() user: AuthUser) {
    return this.rewashRules.cancelPending(this.tenant.requireCompanyId(), user);
  }

  @Get('settings')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Ish haqi sozlamalari' })
  getSettings() {
    return this.payrollService.getSettings();
  }

  @Put('settings')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Ish haqi sozlamalarini yangilash' })
  updateSettings(
    @Body() dto: UpdatePayrollSettingsDto,
    @CurrentUser() user: AuthUser,
  ) {
    // Ish tarifi (foiz, hisoblash usuli) «qachondan» ga bo'ysunadi va
    // tarifi o'zgargan xodimga xabar boradi — shuning uchun to'g'ridan-
    // to'g'ri `payrollService.updateSettings` EMAS.
    return this.rateChanges.updateSettings(dto, user);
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
  updateServiceRates(
    @Body() dto: UpdateServiceRatesDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.rateChanges.updateServiceRates(
      dto.rates,
      dto.rateEffectiveFrom,
      user,
    );
  }

  @Get('rate-changes')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({
    summary: "Ish tarifi o'zgarishlari (odatiy: hali kuchga kirmaganlar)",
  })
  rateChangeList(
    @Query('status') status?: PayRateChangeStatus,
    @Query('workerId') workerId?: string,
  ) {
    const valid = Object.values(PayRateChangeStatus).includes(
      status as PayRateChangeStatus,
    );
    return this.rateChanges.list(
      valid ? status : PayRateChangeStatus.SCHEDULED,
      workerId || undefined,
    );
  }

  @Get('rate-changes/correctable')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({
    summary:
      'Pasaytirishni «Hozirdan» qilish mumkinmi (bugun kiritilgan tarifni tuzatish)',
  })
  async rateChangeCorrectable(
    @Query('source') source: string,
    @Query('workerId') workerId?: string,
  ) {
    const valid = Object.values(PayRateChangeSource).includes(
      source as PayRateChangeSource,
    );
    if (!valid) return { correctable: false };
    return {
      correctable: await this.rateChanges.canCorrectToday(
        source as PayRateChangeSource,
        workerId || undefined,
      ),
    };
  }

  @Delete('rate-changes/:id')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Kuchga kirmagan tarif o'zgarishini bekor qilish" })
  cancelRateChange(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.rateChanges.cancel(id, user);
  }

  @Delete('plans/:workerId/upcoming/:day')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary:
      "Xodimning kelajakdagi shartini bekor qilish (asosiy maosh + ish tarifi, shu kundan)",
  })
  cancelWorkerUpcoming(
    @Param('workerId') workerId: string,
    @Param('day') day: string,
    @CurrentUser() user: AuthUser,
  ) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      throw new BadRequestException('Sana noto‘g‘ri');
    }
    return this.rateChanges.cancelWorkerChangeOn(workerId, day, user);
  }

  @Get('plans/:workerId/rate-changes')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Xodimga ta'sir qilgan ish tarifi o'zgarishlari" })
  workerRateChanges(@Param('workerId') workerId: string) {
    return this.rateChanges.forWorker(workerId);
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
    summary: 'Xodimning asosiy tarif tarixi (oklad/kunlik)',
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
    return this.rateChanges.updateCompensationPlan(workerId, dto, user);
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
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER, UserRole.MANAGER)
  @ApiOperation({
    summary: 'Xodim ish qayd etilgan kunlari (kalendar/jadval — davomat emas)',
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

  // Qo'lda yopish endpointi YO'Q: oylar `PayrollCloseScheduler` bilan
  // avtomatik muhrlanadi. Yopish pulni harakatlantirmaydi (qoldiq jonli,
  // pul «Berdim» bilan beriladi), ya'ni uni odam bosishi shart emas edi.

  // Bekor qilish endpointi ham YO'Q: tuzatish — mukofot/jarima
  // (`payroll_adjustments`), varaqa esa o'zgarmas arxiv.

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

  @Get('me/base-rates')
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
    summary: "Xodimning O'Z asosiy tarif tarixi (nimadan nimaga, qachondan)",
  })
  myBaseRates(@CurrentUser() user: AuthUser) {
    // Maoshi o'zgargan odamning birinchi savoli — «qachondan va nimaga?».
    // Ilgari javob faqat rahbarning tahrir oynasida bor edi.
    return this.payrollService.getBaseRateHistory(user.userId);
  }

  @Get('me/rate-changes')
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
    summary: "Xodimning O'Z ish tarifi o'zgarishlari (kelgusi va o'tgan)",
  })
  myRateChanges(@CurrentUser() user: AuthUser) {
    return this.rateChanges.forWorker(user.userId);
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

  @Get('me/pay-period')
  @Roles(
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
    UserRole.DRIVER,
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.CASHIER,
  )
  @ApiOperation({ summary: 'Joriy to‘lov davri (statistika shu davrni ko‘rsatadi)' })
  myPayPeriod() {
    return this.payrollService.getCurrentPayPeriod();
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

  @Get('me/receipts')
  @Roles(
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
    UserRole.DRIVER,
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.CASHIER,
  )
  @ApiOperation({ summary: 'Xodim tasdiqlashi kerak bo‘lgan pullar' })
  myReceipts(@CurrentUser() user: AuthUser) {
    return this.payReceipts.mine(user);
  }

  @Post('me/receipts/:id/answer')
  @Roles(
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
    UserRole.DRIVER,
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.CASHIER,
  )
  @ApiOperation({ summary: '«Oldim» yoki «Olmadim»' })
  answerReceipt(
    @Param('id') id: string,
    @Body() dto: AnswerPayReceiptDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payReceipts.answer(id, dto, user);
  }

  @Get('me/statement')
  @Roles(
    UserRole.WASHER,
    UserRole.PACKAGER,
    UserRole.ON_SITE_WASHER,
    UserRole.DRIVER,
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.CASHIER,
  )
  @ApiOperation({ summary: "Xodimning o'z hisobi — oylik ko'chirma" })
  myStatement(@CurrentUser() user: AuthUser, @Query('month') month?: string) {
    return this.payrollService.getStatement(user.userId, month);
  }

  @Get('accounts')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Xodim hisoblari: hisoblangan − berilgan = qoldiq' })
  getAccounts(@Query('month') month?: string) {
    // `month` — `YYYY-MM` yoki `all`; qoldiq har doim bugungi.
    return this.payrollService.getAccounts(month);
  }

  // «Bugun kimga to'lash kerak» — ro'yxatni RITM tuzadi, yopish emas.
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

  @Get('accounts/:workerId/statement')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Xodim hisobi — oylik ko'chirma (kunma-kun)" })
  getStatement(
    @Param('workerId') workerId: string,
    @Query('month') month?: string,
  ) {
    return this.payrollService.getStatement(workerId, month);
  }

  @Get('receipts/disputed')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Xodim «olmadim» degan pullar' })
  disputedReceipts() {
    return this.payReceipts.disputed();
  }

  @Post('receipts/:id/decide')
  @Roles(UserRole.COMPANY_ADMIN)
  decideReceipt(
    @Param('id') id: string,
    @Body() dto: DecidePayReceiptDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payReceipts.decide(id, dto, user);
  }

  // Kassir o'ziga yozgan pul — tasdiq faqat rahbarda, sozlama ATAYLAB yo'q.
  @Get('self-payouts')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Rahbar tasdig'ini kutayotgan «o'ziga» to'lovlar" })
  listSelfPayouts(@CurrentUser() user: AuthUser) {
    return this.payrollService.listSelfPayouts(user);
  }

  @Post('self-payouts/:id/approve')
  @Roles(UserRole.COMPANY_ADMIN)
  approveSelfPayout(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.payrollService.approveSelfPayout(id, user);
  }

  @Post('self-payouts/:id/reject')
  @Roles(UserRole.COMPANY_ADMIN)
  rejectSelfPayout(
    @Param('id') id: string,
    @Body() dto: RejectSelfPayoutDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.selfPayouts.reject(id, dto.reason, user);
  }

  @Post('self-payouts/:id/cancel')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  cancelSelfPayout(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.selfPayouts.cancel(id, user);
  }

  @Post('payments')
  @OnePerRequest()
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Xodimga avans/to'lov yozish" })
  recordPayment(
    @Body() dto: RecordEmployeePaymentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.recordPayment(dto, user);
  }

  @Post('adjustments')
  @OnePerRequest()
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Istalgan paytda bonus yoki jarima yozish' })
  recordAdjustment(
    @Body() dto: RecordPayrollAdjustmentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.recordAdjustment(dto, user);
  }

  // Muhrlangan oydagi va tizim yozgan yozuv o'chirilmaydi — bekor qilinadi.
  @Post('adjustments/:id/cancel')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({
    summary: 'Bonus/jarimani bekor qilish (storno, sabab bilan)',
  })
  cancelAdjustment(
    @Param('id') id: string,
    @Body() dto: CancelPayrollAdjustmentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payrollService.cancelAdjustment(id, dto.reason, user);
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
