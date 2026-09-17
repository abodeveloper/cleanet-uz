import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AllowWhenLocked } from '../../common/decorators/subscription.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  ClickCheckoutDto,
  RenewSubscriptionDto,
  SubscriptionActionDto,
  UpdateSubscriptionDto,
  UpdateSubscriptionInvoiceDto,
} from './dto/subscription.dto';
import { SubscriptionsService } from './subscriptions.service';

/**
 * Korxona tarafi — o'z obunasi haqidagi ma'lumot.
 * Hammasi `@AllowWhenLocked()`: obuna bloklanganda ham ko'rinishi kerak,
 * aks holda foydalanuvchi nima bo'lganini bilmay qoladi.
 */
@ApiTags('Obuna')
@ApiBearerAuth()
@Controller('subscription')
@UseGuards(RolesGuard)
export class SubscriptionStatusController {
  constructor(private readonly subscriptions: SubscriptionsService) { }

  @Get('status')
  @AllowWhenLocked()
  @Roles(
    UserRole.COMPANY_ADMIN,
    UserRole.MANAGER,
    UserRole.OPERATOR,
    UserRole.CASHIER,
    UserRole.DRIVER,
    UserRole.WASHER,
    UserRole.ON_SITE_WASHER,
    UserRole.PACKAGER,
  )
  @ApiOperation({ summary: 'Joriy korxona obuna holati' })
  getStatus() {
    return this.subscriptions.getMyStatus();
  }

  @Get('invoices')
  @AllowWhenLocked()
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: "Korxonaning obuna to'lovlari tarixi" })
  getInvoices() {
    return this.subscriptions.listMyInvoices();
  }

  @Post('click/checkout')
  @AllowWhenLocked()
  @Roles(UserRole.COMPANY_ADMIN)
  @ApiOperation({ summary: 'Click orqali obuna to‘lash (havola)' })
  clickCheckout(
    @Body() dto: ClickCheckoutDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.subscriptions.createClickCheckout(dto, user);
  }
}

/**
 * Platforma tarafi — korxonadan tashqaridagi Click ishlari.
 *
 * Alohida controller: bu ro'yxat BITTA korxonaga tegishli emas, u
 * «yakunlanmagan to'lovlar» navbati (hodisa navbati `/platform/outbox` bilan
 * bir xil mantiq — aks holda muammo faqat logda qolib ketardi).
 */
@ApiTags('Obuna')
@ApiBearerAuth()
@Controller('platform/click')
@UseGuards(RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
export class PlatformClickController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Get('unresolved')
  @ApiOperation({
    summary: 'Click boshlagan, lekin yakunlanmagan to‘lovlar',
  })
  unresolved() {
    return this.subscriptions.listUnresolvedClickCheckouts();
  }
}

/** Super admin tarafi — obunani boshqarish. */
@ApiTags('Obuna')
@ApiBearerAuth()
@Controller('companies/:id/subscription')
@UseGuards(RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
export class CompanySubscriptionController {
  constructor(private readonly subscriptions: SubscriptionsService) { }

  @Get()
  @ApiOperation({ summary: 'Korxona obunasi va to‘lovlar tarixi' })
  get(@Param('id') id: string) {
    return this.subscriptions.getCompanySubscription(id);
  }

  @Post('renew')
  @ApiOperation({ summary: "Obunani uzaytirish va to'lovni qayd etish" })
  renew(
    @Param('id') id: string,
    @Body() dto: RenewSubscriptionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.subscriptions.renew(id, dto, user);
  }

  @Patch()
  @ApiOperation({ summary: 'Obuna sozlamalarini o‘zgartirish' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateSubscriptionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.subscriptions.updateSubscription(id, dto, user);
  }

  @Post('suspend')
  @ApiOperation({ summary: "Obunani to'xtatish (faqat ko'rish rejimi)" })
  suspend(
    @Param('id') id: string,
    @Body() dto: SubscriptionActionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.subscriptions.suspend(id, dto, user);
  }

  @Post('resume')
  @ApiOperation({ summary: 'Obunani tiklash' })
  resume(
    @Param('id') id: string,
    @Body() dto: SubscriptionActionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.subscriptions.resume(id, dto, user);
  }

  @Post('cancel')
  @ApiOperation({ summary: 'Shartnomani bekor qilish' })
  cancel(
    @Param('id') id: string,
    @Body() dto: SubscriptionActionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.subscriptions.cancel(id, dto, user);
  }

  @Patch('invoices/:invoiceId')
  @ApiOperation({ summary: "To'lov yozuvini tuzatish" })
  updateInvoice(
    @Param('id') id: string,
    @Param('invoiceId') invoiceId: string,
    @Body() dto: UpdateSubscriptionInvoiceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.subscriptions.updateInvoice(id, invoiceId, dto, user);
  }

  @Post('invoices/:invoiceId/cancel')
  @ApiOperation({ summary: "To'lov yozuvini bekor qilish (muddat qaytariladi)" })
  cancelInvoice(
    @Param('id') id: string,
    @Param('invoiceId') invoiceId: string,
    @Body() dto: SubscriptionActionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.subscriptions.cancelInvoice(id, invoiceId, dto, user);
  }
}
