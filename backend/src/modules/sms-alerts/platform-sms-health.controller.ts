import { Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { SmsAlertsService } from './sms-alerts.service';

@ApiTags('Platforma SMS')
@ApiBearerAuth()
@Controller('platform/sms')
export class PlatformSmsHealthController {
  constructor(private readonly alerts: SmsAlertsService) {}

  /** Eskiz hisobi va tannarx rejimidagi korxonalar oldindan to'lagan pul. */
  @Get('eskiz-health')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({
    summary: 'Eskiz balansi va tannarxdagi korxonalar balansi jami',
  })
  health() {
    return this.alerts.eskizHealth();
  }

  /** Oxirgi ketgan SMS'ning Eskiz narxi — `parseSmsPrice` uni taniydimi. */
  @Post('price-check')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Eskiz SMS narxi javobini tekshirish' })
  priceCheck() {
    return this.alerts.priceCheck();
  }
}
