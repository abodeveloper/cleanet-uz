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
import { SetCompanySmsNameDto } from './dto/set-company-sms-name.dto';
import { SubmitEskizTemplateDto } from './dto/submit-eskiz-template.dto';
import { TestSmsTemplateDto } from './dto/test-sms-template.dto';
import {
  annotateSmsSample,
  customerSmsTemplateSamples,
  isPerCompanySmsKind,
  webOtpDomain,
} from './customer-sms';
import { CustomerSmsService } from './customer-sms.service';
import { EskizSmsService } from './eskiz-sms.service';
import { CompanySmsTemplatesService } from './company-sms-templates.service';
import {
  ESKIZ_GATEWAY_TEST_TEXT,
  PASSWORD_RESET_SMS_TEMPLATE_SAMPLE,
  eskizTemplateState,
  matchEskizTemplate,
  normalizeTemplateText,
  toEskizMobilePhone,
} from './eskiz-sms.util';

@ApiTags('Platforma SMS')
@ApiBearerAuth()
@Controller('platform/sms')
export class PlatformSmsController {
  constructor(
    private readonly eskizSms: EskizSmsService,
    private readonly customerSms: CustomerSmsService,
    private readonly companyTemplates: CompanySmsTemplatesService,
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
   * Korxonaning SMS'dagi qisqa nomi — rahbarning «Sozlamalar → SMS» dagi
   * maydoni bilan BITTA qoida (`setSmsName`: tekshiruv va kod shablonini
   * Eskiz'ga yuborish). Super admin har korxonaga rahbar hisobisiz qo'yadi.
   */
  @Post('companies/:id/name')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Korxonaning SMS’dagi qisqa nomini o‘rnatish' })
  setCompanySmsName(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetCompanySmsNameDto,
  ) {
    return this.customerSms.setSmsName(id, dto.smsName);
  }

  /**
   * Korxona kod shablonlarini HOZIR Eskiz'ga yuborish (30 daqiqani
   * kutmasdan) va holatini yangilash. Rad etilgani ham qayta yuboriladi.
   */
  @Post('companies/:id/templates/sync')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Korxona kod shablonlarini Eskiz’ga hozir yuborish' })
  async syncCompanyTemplates(@Param('id', ParseUUIDPipe) id: string) {
    await this.companyTemplates.sync(id, null, { force: true });
    await this.companyTemplates.refresh().catch(() => undefined);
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
    return { templates: this.samples() };
  }

  /**
   * Har namuna Eskiz kabinetida bormi va qaysi holatda — Eskiz API'dan
   * (`GET /api/user/templates`), matni bo'yicha solishtiriladi.
   * Eskiz javob bermasa sahifa yiqilmaydi: `error` da sababi.
   */
  @Get('templates/eskiz')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Namunalarning Eskiz moderatsiya holati' })
  async eskizTemplates() {
    let list;
    try {
      list = await this.eskizSms.listTemplates();
    } catch (err) {
      return {
        configured: true,
        error: err instanceof Error ? err.message : String(err),
        items: [],
        others: 0,
      };
    }
    if (!list) return { configured: false, error: null, items: [], others: 0 };
    const used = new Set<string>();
    const items = this.samples().map((s) => {
      const hit = matchEskizTemplate(s.text, list);
      if (hit) used.add(String(hit.id));
      return {
        text: s.text,
        // Kod SMS'i — namuna emas, har korxonaga o'z nomi bilan alohida
        // (`CompanySmsTemplatesService`); umumiy namuna Eskiz'ga yuborilmaydi.
        perCompany: isPerCompanySmsKind(s.kind),
        eskiz: hit
          ? {
              id: hit.id,
              state: eskizTemplateState(hit.status),
              raw: hit.status,
            }
          : null,
      };
    });
    // Korxonalarning o'z kod shablonlari «boshqa matn» emas.
    const companyTexts = await this.companyTemplates.allTexts();
    const others = list.filter(
      (t) =>
        !used.has(String(t.id)) &&
        !companyTexts.some((text) => matchEskizTemplate(text, [t])),
    ).length;
    const companyCodeTemplates = companyTexts.length;
    return { configured: true, error: null, items, others, companyCodeTemplates };
  }

  /**
   * Namunani Eskiz moderatsiyasiga yuboradi. Faqat platforma namunasi —
   * erkin matn shlyuzga o'tmaydi (shartnoma: faqat xizmat SMS). Tasdiqlangan
   * yoki moderatsiyadagi matn qayta yuborilmaydi.
   */
  @Post('templates/eskiz')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Namunani Eskiz moderatsiyasiga yuborish' })
  async submitEskizTemplate(@Body() dto: SubmitEskizTemplateDto) {
    const want = normalizeTemplateText(dto.text);
    const sample = this.samples().find(
      (s) => normalizeTemplateText(s.text) === want,
    );
    if (!sample) {
      throw new BadRequestException(
        'Faqat Cleanet shablon namunalarini yuborish mumkin.',
      );
    }
    if (isPerCompanySmsKind(sample.kind)) {
      throw new BadRequestException(
        'Kod shabloni har korxonaga o‘z nomi bilan alohida yuboriladi — bu namuna emas.',
      );
    }
    let ok: boolean;
    try {
      const list = await this.eskizSms.listTemplates();
      const hit = list ? matchEskizTemplate(sample.text, list) : null;
      const state = hit ? eskizTemplateState(hit.status) : null;
      if (
        state === 'approved' ||
        state === 'moderation' ||
        state === 'in_process'
      ) {
        throw new BadRequestException(
          state === 'approved'
            ? 'Bu shablon Eskiz’da allaqachon tasdiqlangan.'
            : 'Bu shablon Eskiz’da allaqachon moderatsiyada.',
        );
      }
      ok = await this.eskizSms.submitTemplate(sample.text);
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      throw new ServiceUnavailableException(
        (err instanceof Error ? err.message : String(err)).trim() ||
          'Eskiz shablonni qabul qilmadi.',
      );
    }
    if (!ok) {
      throw new BadRequestException(
        'Eskiz sozlanmagan. Avval Platforma → SMS da email va API parolini saqlang.',
      );
    }
    return { success: true };
  }

  /**
   * Namunani AYNAN ko'rinishida sinab yuboradi (super admin o'z raqamiga):
   * Eskiz shablonni tasdiqlaganmi — SMS yetib kelsa, tasdiqlangan. Faqat
   * platforma namunasi (erkin matn shlyuzga o'tmaydi); platforma
   * o'chirgichidan mustaqil (test SMS kabi), korxona hisobiga yozilmaydi.
   */
  @Post('templates/test')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Shablon namunasini sinab yuborish' })
  async testTemplate(@Body() dto: TestSmsTemplateDto) {
    const want = normalizeTemplateText(dto.text);
    const sample = this.samples().find(
      (s) => normalizeTemplateText(s.text) === want,
    );
    if (!sample) {
      throw new BadRequestException(
        'Faqat Cleanet shablon namunalarini sinab yuborish mumkin.',
      );
    }
    if (isPerCompanySmsKind(sample.kind)) {
      throw new BadRequestException(
        'Kod shabloni har korxonaga alohida — uni korxona nomi bilan sinab bo‘lmaydi.',
      );
    }
    if (!toEskizMobilePhone(dto.phone)) {
      throw new BadRequestException(
        'Telefon noto‘g‘ri. Masalan: +998901234567',
      );
    }
    let sent: boolean;
    try {
      sent = await this.eskizSms.send(dto.phone, sample.text, {
        ignoreSwitch: true,
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      throw new ServiceUnavailableException(
        detail.trim() ||
          'SMS yuborilmadi — shablon Eskiz’da hali tasdiqlanmagan bo‘lishi mumkin.',
      );
    }
    if (!sent) {
      throw new BadRequestException(
        'Eskiz sozlanmagan. Avval Platforma → SMS da email va API parolini saqlang.',
      );
    }
    return { success: true };
  }

  /** Platformaning hamma SMS namunalari — sahifa ham, Eskiz holati ham shundan. */
  private samples() {
    return [
      annotateSmsSample(
        'password_reset',
        PASSWORD_RESET_SMS_TEMPLATE_SAMPLE,
        [['code', '0000']],
        'password_reset.default',
      ),
      ...customerSmsTemplateSamples(webOtpDomain(process.env.FRONTEND_URL)),
    ];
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
      const sent = await this.eskizSms.send(
        dto.phone,
        ESKIZ_GATEWAY_TEST_TEXT,
        {
          ignoreSwitch: true,
        },
      );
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
