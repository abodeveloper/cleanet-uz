import { Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { PlatformSmsOverviewService } from './platform-sms-overview.service';
import { SmsAlertsService } from './sms-alerts.service';

@ApiTags('Platforma SMS')
@ApiBearerAuth()
@Controller('platform/sms')
export class PlatformSmsHealthController {
  constructor(
    private readonly alerts: SmsAlertsService,
    private readonly overviewSvc: PlatformSmsOverviewService,
  ) {}

  /** «SMS xizmati»: hamma korxonaning SMS puli va shu oy sarfi (faqat o'qish). */
  @Get('overview')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Korxonalar SMS balansi, to‘ldirish va sarfi' })
  overview() {
    return this.overviewSvc.overview();
  }

  /** Bitta korxona nima jo'natdi — so'nggi SMS'lar va xabarnomalar. */
  @Get('companies/:id/messages')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Korxonaning so‘nggi SMS’lari va xabarnomalari' })
  companyMessages(@Param('id', ParseUUIDPipe) id: string) {
    return this.overviewSvc.companyMessages(id);
  }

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
