import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  CollectAdvanceDto,
  CollectPaymentDto,
  CompleteOrderDto,
  ConfirmDriverHandoverDto,
  ConfirmHandoverDto,
  CreatePaymentDto,
  RefundPaymentDto,
  RepayDebtDto,
} from './dto/payment.dto';
import { PaymentsService } from './payments.service';

@ApiTags("To'lovlar")
@ApiBearerAuth()
@Controller('payments')
@UseGuards(RolesGuard)
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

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
  @Roles(UserRole.DRIVER, UserRole.ON_SITE_WASHER)
  @ApiOperation({
    summary:
      "Haydovchi/joyida yuvuvchining o'zi yig'gan, kassaga topshirilishi kutilayotgan to'lovlar",
  })
  findMyPendingHandovers(@CurrentUser() user: AuthUser) {
    return this.paymentsService.findMyPendingHandovers(user);
  }

  @Post()
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  create(@Body() dto: CreatePaymentDto) {
    return this.paymentsService.create(dto);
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
  @Roles(UserRole.DRIVER)
  @ApiOperation({
    summary:
      'Olib kelish paytida mijozdan avans qabul qilish (buyurtma yopilmaydi)',
  })
  collectAdvance(
    @Param('orderId') orderId: string,
    @Body() dto: CollectAdvanceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.collectAdvance(orderId, dto, user);
  }

  @Patch('advance/:id')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Kutilayotgan avansni tahrirlash (haydovchi)' })
  updateAdvance(
    @Param('id') paymentId: string,
    @Body() dto: CollectAdvanceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.updateAdvance(paymentId, dto, user);
  }

  @Delete('advance/:id')
  @Roles(UserRole.DRIVER)
  @ApiOperation({ summary: 'Kutilayotgan avansni bekor qilish (haydovchi)' })
  cancelAdvance(@Param('id') paymentId: string, @CurrentUser() user: AuthUser) {
    return this.paymentsService.cancelAdvance(paymentId, user);
  }

  @Post(':id/confirm-handover')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({
    summary:
      "Haydovchidan to'lovni qabul qilish. Naqd uchun qisman summa mumkin — qoldiq haydovchida qoladi.",
  })
  confirmHandover(
    @Param('id') paymentId: string,
    @Body() dto: ConfirmHandoverDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.confirmHandover(paymentId, user, dto.amount);
  }

  @Post('confirm-driver-handover')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
  @ApiOperation({
    summary: "Haydovchining barcha naqd to'lovlarini bir vaqtda tasdiqlash",
  })
  confirmDriverHandover(
    @Body() dto: ConfirmDriverHandoverDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.confirmDriverHandover(dto.driverId, user);
  }

  @Post('orders/:orderId/complete')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.OPERATOR, UserRole.CASHIER)
  @ApiOperation({ summary: "Ofisda to'lov qabul qilib buyurtmani yopish" })
  completeOrder(
    @Param('orderId') orderId: string,
    @Body() dto: CompleteOrderDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.paymentsService.completeOrder(orderId, dto, user);
  }

  @Post(':id/refund')
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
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
  @Roles(UserRole.COMPANY_ADMIN, UserRole.CASHIER)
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
}
