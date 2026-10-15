import { Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { CustomerPayLinkService } from './customer-pay-link.service';

/** Havola yaratish (`POST /payments/orders/:id/click/checkout`) bilan bir xil rollar. */
const CHECKOUT_ROLES = [
  UserRole.COMPANY_ADMIN,
  UserRole.CASHIER,
  UserRole.OPERATOR,
  UserRole.MANAGER,
  UserRole.DRIVER,
  UserRole.ON_SITE_WASHER,
  UserRole.PACKAGER,
  UserRole.WASHER,
];

@ApiTags("To'lovlar")
@ApiBearerAuth()
@Controller('payments')
@UseGuards(RolesGuard)
export class CustomerPayLinkController {
  constructor(private readonly payLinks: CustomerPayLinkService) {}

  @Get(':paymentId/click/bot-share')
  @Roles(...CHECKOUT_ROLES)
  @ApiOperation({ summary: 'Click havolasini mijozga botda yuborish mumkinmi' })
  status(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payLinks.status(paymentId, user);
  }

  @Post(':paymentId/click/bot-share')
  @Roles(...CHECKOUT_ROLES)
  @ApiOperation({ summary: 'Click havolasini mijozga korxona botida yuborish' })
  send(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.payLinks.send(paymentId, user);
  }
}
