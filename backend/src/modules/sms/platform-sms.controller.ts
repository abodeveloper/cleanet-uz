import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../../common/enums';
import { SendEskizTestSmsDto } from './dto/send-eskiz-test-sms.dto';
import {
  annotateSmsSample,
  customerSmsTemplateSamples,
  webOtpDomain,
} from './customer-sms';
import { CustomerSmsService } from './customer-sms.service';
import { EskizSmsService } from './eskiz-sms.service';
import {
  ESKIZ_GATEWAY_TEST_TEXT,
  PASSWORD_RESET_SMS_TEMPLATE_SAMPLE,
  toEskizMobilePhone,
} from './eskiz-sms.util';

@ApiTags('Platforma SMS')
@ApiBearerAuth()
@Controller('platform/sms')
export class PlatformSmsController {
  constructor(
    private readonly eskizSms: EskizSmsService,
    private readonly customerSms: CustomerSmsService,
  ) {}

  /**
   * Korxona sahifasidagi «SMS» kartasi: qoida (nega ketmaydi), amaldagi
   * chegara va shu oy sarfi. O'zgartirish — `PATCH /companies/:id`
   * (`smsAllowed`, `smsMonthlyLimit`) — nazorat jurnaliga tushadi.
   */
  @Get('companies/:id')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Korxonaning SMS holati va oylik sarfi' })
  companySms(@Param('id', ParseUUIDPipe) id: string) {
    return this.customerSms.overview(id);
  }

  /**
   * Eskiz kabinetiga («Mening matnlarim») moderatsiyaga yuboriladigan
   * namunalar. Tasdiqlanmagan shablon bo'yicha SMS Eskiz'da rad etiladi.
   */
  @Get('templates')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Eskiz moderatsiyasi uchun SMS shablon namunalari' })
  templates() {
    return {
      templates: [
        annotateSmsSample(
          'password_reset',
          PASSWORD_RESET_SMS_TEMPLATE_SAMPLE,
          [['code', '0000']],
          'password_reset.default',
        ),
        ...customerSmsTemplateSamples(webOtpDomain(process.env.FRONTEND_URL)),
      ],
    };
  }

  @Post('test')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({
    summary:
      'Eskiz test SMS («Bu Eskiz dan test») — gateway ulanishini tekshirish',
  })
  async sendTest(@Body() dto: SendEskizTestSmsDto) {
    if (!(await this.eskizSms.isConfigured())) {
      throw new BadRequestException(
        'Eskiz sozlanmagan. Avval Platforma → SMS da email va API parolini saqlang.',
      );
    }
    if (!toEskizMobilePhone(dto.phone)) {
      throw new BadRequestException(
        'Telefon noto‘g‘ri. Masalan: +998901234567',
      );
    }

    try {
      const sent = await this.eskizSms.send(dto.phone, ESKIZ_GATEWAY_TEST_TEXT, {
        ignoreSwitch: true,
      });
      if (!sent) {
        throw new BadRequestException(
          'Eskiz sozlanmagan. Avval Platforma → SMS da email va API parolini saqlang.',
        );
      }
    } catch (err) {
      if (
        err instanceof BadRequestException ||
        err instanceof ServiceUnavailableException
      ) {
        throw err;
      }
      const detail = err instanceof Error ? err.message : String(err);
      throw new ServiceUnavailableException(
        detail.trim() ||
          'Test SMS yuborilmadi. Eskiz kabineti va balansni tekshiring.',
      );
    }

    return {
      success: true,
      message: `Test SMS yuborildi: «${ESKIZ_GATEWAY_TEST_TEXT}»`,
      text: ESKIZ_GATEWAY_TEST_TEXT,
    };
  }
}
