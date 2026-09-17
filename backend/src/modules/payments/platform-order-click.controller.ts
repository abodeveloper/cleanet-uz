import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PaymentsService } from '../payments/payments.service';

/**
 * Platforma — buyurtma Click’lari (korxona mijoz to‘lovi).
 * Obuna Click unresolved `/platform/click/unresolved` da alohida.
 */
@ApiTags('Click')
@ApiBearerAuth()
@Controller('platform/click/orders')
@UseGuards(RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
export class PlatformOrderClickController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('unresolved')
  @ApiOperation({
    summary: 'Barcha korxonalar: Prepare bor, Complete yo‘q buyurtma to‘lovlari',
  })
  unresolved() {
    return this.payments.listUnresolvedClickPayments(null);
  }
}
