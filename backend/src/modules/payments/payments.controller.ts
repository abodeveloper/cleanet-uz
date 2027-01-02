import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  OnePerRequest,
  SerialId,
  SerialWritesInterceptor,
} from '../../common/concurrency/serial-writes.interceptor';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  AnswerHandoverShortDto,
  CollectAdvanceDto,
  CollectPaymentDto,
  CompleteOrderDto,
  ConfirmDriverHandoverDto,
  ConfirmHandoverDto,
  CreatePaymentDto,
  DecideHandoverShortDto,
  HandOverCashDto,
  RefundPaymentDto,
  RepayDebtDto,
  ResolveDigitalHandoverDto,
  ReconcileClickPaymentDto,
} from './dto/payment.dto';
import { CashHandoverService } from './cash-handover.service';
import { PaymentsService } from './payments.service';
import { WaiverRequestsService } from './waiver-requests.service';
import {
  RejectWaiverRequestDto,
  SettleStaffLiabilityDto,
  StaffLiabilitiesQueryDto,
} from './dto/waiver-request.dto';
import { OrderClickCheckoutDto } from '../click/dto/company-click.dto';
import { ManagerGate } from '../../common/decorators/requires-action.decorator';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import { ActionPermissionGuard } from '../../common/guards/action-permission.guard';

/** Mijozdan pul yig'ib, kassirga topshiradiganlar. */
const CASH_COLLECTOR_ROLES = [
  UserRole.DRIVER,
  UserRole.ON_SITE_WASHER,
  UserRole.PACKAGER,
  UserRole.WASHER,
  UserRole.COMPANY_ADMIN,
];

@ApiTags("To'lovlar")
@ApiBearerAuth()
@Controller('payments')
@UseGuards(RolesGuard, ActionPermissionGuard)
@UseInterceptors(SerialWritesInterceptor)
@SerialId('payment')
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly waiverRequestsService: WaiverRequestsService,
    private readonly cashHandover: CashHandoverService,
  ) { }

  @Get()
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  findAll() {
    return this.paymentsService.findAll();
  }

  @Get('pending-handover')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: "Haydovchidan kutilayotgan naqd to'lovlar" })
  findPendingHandovers() {
    return this.paymentsService.findPendingHandovers();
  }

  @Get('my-pending-handover')
  @Roles(...CASH_COLLECTOR_ROLES)
  @ApiOperation({
    summary:
      "Xodimning o'zi yig'gan, kassaga topshirilishi kutilayotgan to'lovlar",
  })
  findMyPendingHandovers(@CurrentUser() user: AuthUser) {
    return this.paymentsService.findMyPendingHandovers(user);
  }

  @Post('my-handover')
  @Roles(...CASH_COLLECTOR_ROLES)
  @ApiOperation({
    summary: '«Topshirdim»: qo‘lidagi naqdni kassirga berganini belgilash',
  })
  handOverMyCash(@Body() dto: HandOverCashDto, @CurrentUser() user: AuthUser) {
    return this.cashHandover.handOver(user, dto.amount);
  }

  @Delete('my-handover')
  @Roles(...CASH_COLLECTOR_ROLES)
  @ApiOperation({ summary: '«Topshirdim» belgisini bekor qilish' })
  undoMyHandOver(@CurrentUser() user: AuthUser) {
    return this.cashHandover.undoHandOver(user);
  }

  @Post('handover-shorts/:id/answer')
  @Roles(...CASH_COLLECTOR_ROLES)
  @ApiOperation({ summary: 'Kam qabul qilingan pulga xodim javobi' })
  answerHandoverShort(
    @Param('id') id: string,
    @Body() dto: AnswerHandoverShortDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.cashHandover.answer(id, dto, user);
  }

  @Post('handover-shorts/:id/decide')
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Rahbar qarori: qolgan pul kimda' })
  decideHandoverShort(
    @Param('id') id: string,
    @Body() dto: DecideHandoverShortDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.cashHandover.decide(id, dto, user);
  }

  @Post()
  @OnePerRequest()
  // Pulni faqat kassir qabul qiladi (kassa-model.md, 0-qoida).
  @Roles(UserRole.CASHIER)
  create(@Body() dto: CreatePaymentDto, @CurrentUser() user: AuthUser) {
    return this.paymentsService.create(dto, user);
  }

  @Post('orders/:orderId/collect')
  @Roles(UserRole.DRIVER, UserRole.ON_SITE_WASHER)
  @ApiOperation({
    summary:
      "Mijozdan to'lov qabul qilish (naqd — kassaga topshirish kutiladi)",
  })
  collectFromCustomer(
    @Param('orderId') orderId: string,
    @Body() dto: CollectPaymentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.collectFromCustomer(orderId, dto, user);
  }

  @Post('orders/:orderId/collect-advance')
  @Roles(
    UserRole.DRIVER,
    UserRole.PACKAGER,
    UserRole.WASHER,
    UserRole.COMPANY_ADMIN,
  )
  @ApiOperation({
    summary:
      'Olib kelish / tsex stolida mijozdan avans qabul qilish (buyurtma yopilmaydi)',
  })
  collectAdvance(
    @Param('orderId') orderId: string,
    @Body() dto: CollectAdvanceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.collectAdvance(orderId, dto, user);
  }

  @Post('orders/:orderId/click/checkout')

  @ManagerGate(COMPANY_ACTIONS.MANAGER_ORDERS)
  @Roles(
    UserRole.COMPANY_ADMIN,
    UserRole.CASHIER,
    UserRole.OPERATOR,
    UserRole.MANAGER,
    UserRole.DRIVER,
    UserRole.ON_SITE_WASHER,
    UserRole.PACKAGER,
    UserRole.WASHER,
  )
  @ApiOperation({
    summary: 'Click onlayn to‘lov havolasi (QR) — korxona merchant',
  })
  createOrderClickCheckout(
    @Param('orderId') orderId: string,
    @Body() dto: OrderClickCheckoutDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.createOrderClickCheckout(orderId, dto, user);
  }

  @Patch('advance/:id')
  @Roles(
    UserRole.DRIVER,
    UserRole.PACKAGER,
    UserRole.WASHER,
    UserRole.COMPANY_ADMIN,
  )
  @ApiOperation({ summary: 'Kutilayotgan avansni tahrirlash' })
  updateAdvance(
    @Param('id') paymentId: string,
    @Body() dto: CollectAdvanceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.updateAdvance(paymentId, dto, user);
  }

  @Delete('advance/:id')
  @Roles(
    UserRole.DRIVER,
    UserRole.PACKAGER,
    UserRole.WASHER,
    UserRole.ON_SITE_WASHER,
    UserRole.OPERATOR,
    UserRole.CASHIER,
    UserRole.COMPANY_ADMIN,
  )
  @ApiOperation({
    summary:
      'Kutilayotgan avans yoki onlayn Click PENDING havolasini (avans/yakuniy) bekor qilish',
  })
  cancelAdvance(@Param('id') paymentId: string, @CurrentUser() user: AuthUser) {
    return this.paymentsService.cancelAdvance(paymentId, user);
  }

  @Get('click/unresolved')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({
    summary:
      'Click Prepare o‘tgan, Complete kelmagan to‘lovlar (tekshirish navbati)',
  })
  listUnresolvedClick() {
    return this.paymentsService.listUnresolvedClickPayments();
  }

  @Post(':id/click/reconcile')
  // Onlayn Click holatini Click tizimidan qayta so'rash — texnik tekshiruv,
  // pul kassaga tushmaydi va hech kim qo'lga olmaydi: qabul emas.
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({
    summary:
      'Yakunlanmagan Click: Merchant API (auto) yoki qo‘lda confirm/reject',
  })
  reconcileClick(
    @Param('id') paymentId: string,
    @Body() dto: ReconcileClickPaymentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.reconcileClickPayment(
      paymentId,
      user,
      dto.action ?? 'auto',
    );
  }

  @Post(':id/confirm-handover')
  // Pulni faqat kassir qabul qiladi (kassa-model.md, 0-qoida).
  @Roles(UserRole.CASHIER)
  @ApiOperation({
    summary:
      "Haydovchidan to'lovni qabul qilish. Naqd uchun qisman summa mumkin — qoldiq haydovchida qoladi.",
  })
  confirmHandover(
    @Param('id') paymentId: string,
    @Body() dto: ConfirmHandoverDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.confirmHandover(paymentId, user, dto.amount, dto.note);
  }

  @Post(':id/resolve-digital-handover')
  // Pulni faqat kassir qabul qiladi (kassa-model.md, 0-qoida).
  @Roles(UserRole.CASHIER)
  @ApiOperation({
    summary:
      "Click/terminal: chek bo‘yicha tasdiqlash yoki rad. Farq — jarima yoki mijoz qarzi.",
  })
  resolveDigitalHandover(
    @Param('id') paymentId: string,
    @Body() dto: ResolveDigitalHandoverDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.resolveDigitalHandover(paymentId, dto, user);
  }

  @Post('confirm-driver-handover')
  // Pulni faqat kassir qabul qiladi (kassa-model.md, 0-qoida).
  @Roles(UserRole.CASHIER)
  @ApiOperation({
    summary: "Haydovchining barcha naqd to'lovlarini bir vaqtda tasdiqlash",
  })
  confirmDriverHandover(
    @Body() dto: ConfirmDriverHandoverDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.confirmDriverHandover(dto.driverId, user, dto);
  }

  @Post('orders/:orderId/complete')
  // Pulni faqat kassir qabul qiladi (kassa-model.md, 0-qoida).
  @Roles(UserRole.CASHIER)
  @ApiOperation({ summary: "Ofisda to'lov qabul qilib buyurtmani yopish" })
  completeOrder(
    @Param('orderId') orderId: string,
    @Body() dto: CompleteOrderDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.completeOrder(orderId, dto, user);
  }

  @Post(':id/refund')
  @OnePerRequest()
  // Pulni faqat kassir qabul qiladi (kassa-model.md, 0-qoida).
  @Roles(UserRole.CASHIER)
  @ApiOperation({
    summary: "To'lovni qaytarish (to'liq yoki qisman) — sabab majburiy",
  })
  refundPayment(
    @Param('id') paymentId: string,
    @Body() dto: RefundPaymentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.refundPayment(paymentId, dto, user);
  }

  @Post('customers/:customerId/repay-debt')
  // Pulni faqat kassir qabul qiladi (kassa-model.md, 0-qoida).
  @Roles(UserRole.CASHIER)
  @ApiOperation({
    summary: "Mijoz qarzini to'lash (eng eski buyurtmalardan FIFO)",
  })
  repayDebt(
    @Param('customerId') customerId: string,
    @Body() dto: RepayDebtDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.repayDebt(customerId, dto, user);
  }

  @Get('customers/:customerId/debt-payments')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.OPERATOR, UserRole.CASHIER)
  @ApiOperation({ summary: "Mijozning qarz to'lovlari tarixi" })
  findDebtPayments(@Param('customerId') customerId: string) {
    return this.paymentsService.findDebtPayments(customerId);
  }

  @Get('customers/:customerId/payments')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.OPERATOR, UserRole.CASHIER)
  @ApiOperation({ summary: "Mijozning barcha to'lovlari" })
  findCustomerPayments(@Param('customerId') customerId: string) {
    return this.paymentsService.findCustomerPayments(customerId);
  }

  @Get('waiver-requests/pending')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Tasdiqlanishi kerak bo‘lgan kechish so‘rovlari' })
  findPendingWaiverRequests() {
    return this.waiverRequestsService.findPendingRequests();
  }

  @Get('waiver-requests/pending/count')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  countPendingWaiverRequests() {
    return this.waiverRequestsService.countPending().then((count) => ({ count }));
  }

  @Get('waiver-requests/history')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Ko‘rib chiqilgan kechish so‘rovlari tarixi' })
  findWaiverRequestHistory(@Query() query: PaginationQueryDto) {
    return this.waiverRequestsService.findReviewedRequests(query);
  }

  @Patch('waiver-requests/:id/approve')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  async approveWaiverRequest(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const result = await this.waiverRequestsService.approveRequest(id, user);
    if (result.customerId) {
      await this.paymentsService.refreshCustomerDebt(result.customerId);
    }
    return result;
  }

  @Patch('waiver-requests/:id/reject')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  async rejectWaiverRequest(
    @Param('id') id: string,
    @Body() dto: RejectWaiverRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    const result = await this.waiverRequestsService.rejectRequest(id, dto, user);
    if (result.request.customerId) {
      await this.paymentsService.refreshCustomerDebt(result.request.customerId);
    }
    return result;
  }

  @Get('my-liabilities/summary')
  @Roles(UserRole.DRIVER, UserRole.ON_SITE_WASHER)
  @ApiOperation({ summary: 'Ochiq jarimalar jamlanmasi' })
  summarizeMyLiabilities(@CurrentUser() user: AuthUser) {
    return this.waiverRequestsService.summarizeMyLiabilities(user);
  }

  @Get('my-liabilities')
  @Roles(UserRole.DRIVER, UserRole.ON_SITE_WASHER)
  findMyLiabilities(
    @CurrentUser() user: AuthUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.waiverRequestsService.findMyLiabilities(user, query);
  }

  @Get('my-waivers/pending/count')
  @Roles(UserRole.DRIVER, UserRole.ON_SITE_WASHER)
  countMyPendingWaivers(@CurrentUser() user: AuthUser) {
    return this.waiverRequestsService
      .countMyPendingWaivers(user)
      .then((count) => ({ count }));
  }

  @Get('my-waivers/pending')
  @Roles(UserRole.DRIVER, UserRole.ON_SITE_WASHER)
  @ApiOperation({ summary: 'Kutilayotgan kechish so‘rovlari' })
  findMyPendingWaivers(@CurrentUser() user: AuthUser) {
    return this.waiverRequestsService.findMyPendingWaivers(user);
  }

  @Get('my-waivers/history')
  @Roles(UserRole.DRIVER, UserRole.ON_SITE_WASHER)
  @ApiOperation({ summary: 'Ko‘rib chiqilgan kechishlar tarixi' })
  findMyWaiverHistory(
    @CurrentUser() user: AuthUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.waiverRequestsService.findMyWaiverHistory(user, query);
  }

  @Get('staff-liabilities/summary')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Kechishdan kelgan xodim jarimalari jamlanmasi' })
  summarizeStaffLiabilities() {
    return this.waiverRequestsService.summarizeStaffLiabilities();
  }

  @Get('staff-liabilities/workers')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Jarimasi bo‘lgan xodimlar (filtr uchun)' })
  listStaffLiabilityWorkers() {
    return this.waiverRequestsService.listStaffLiabilityWorkers();
  }

  @Get('staff-liabilities')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({ summary: 'Kechishdan kelgan xodim jarimalari' })
  findStaffLiabilities(@Query() query: StaffLiabilitiesQueryDto) {
    return this.waiverRequestsService.findStaffLiabilities(query);
  }

  @Patch('staff-liabilities/:id/settle')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  settleStaffLiability(
    @Param('id') id: string,
    @Body() dto: SettleStaffLiabilityDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.waiverRequestsService.settleLiability(id, dto, user);
  }
}
