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
import { SubmitCodeTemplateDto } from './dto/submit-code-template.dto';
import { TestSmsTemplateDto } from './dto/test-sms-template.dto';
import {
  annotateSmsSample,
  codeSmsSamples,
  customerSmsTemplateSamples,
  fillSmsSample,
  isCompanyFixedSmsKind,
  smsPlain,
} from './customer-sms';
import { SmsCodeTemplatesService } from './sms-code-templates.service';
import { CustomerSmsService } from './customer-sms.service';
import { EskizSmsService } from './eskiz-sms.service';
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
    private readonly codeTemplates: SmsCodeTemplatesService,
  ) {}

  /**
   * Korxona sahifasidagi «SMS» kartasi: qoida (nega ketmaydi), amaldagi
   * chegara, ustama va shu oy sarfi. O'zgartirish — `PATCH /companies/:id`
   * (`smsAllowed`, `smsMonthlyLimit`, `smsBilling`, `smsMarkupPct`) —
   * nazorat jurnaliga tushadi.
   */
  @Get('companies/:id')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Korxonaning SMS holati va oylik sarfi' })
  companySms(@Param('id', ParseUUIDPipe) id: string) {
    return this.customerSms.adminOverview(id);
  }

  /**
   * Korxonaning SMS'dagi qisqa nomi — rahbarning «Sozlamalar → Mijozlarga xabarlar» dagi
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
    // Korxonalarning kod matnlari «boshqa» emas — ular pastdagi ro'yxatda.
    const used = await this.codeTemplates.companyTemplateIds(list);
    const items = this.samples().map((s) => {
      const hit = matchEskizTemplate(s.text, list);
      if (hit) used.add(String(hit.id));
      return {
        text: s.text,
        eskiz: hit
          ? {
              id: hit.id,
              state: eskizTemplateState(hit.status),
              raw: hit.status,
            }
          : null,
      };
    });
    const others = list.filter((t) => !used.has(String(t.id))).length;
    return { configured: true, error: null, items, others };
  }

  /**
   * Kod SMS'lari har korxona nomi bilan alohida tasdiqlanadi (Eskiz,
   * 2026-12-03): har faol korxonaning matni, izohi va Eskiz'dagi holati.
   * Tasdiqlanmagan korxonaning kodi «Cleanet» nomi bilan ketadi.
   */
  @Get('templates/companies')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Korxonalarning kod SMS matnlari va Eskiz holati' })
  companyCodeTemplates() {
    return this.codeTemplates.companiesOverview();
  }

  // Korxona nomi o'zgaruvchan namunalar (buyurtma SMS'lari) — faqat Eskiz
  // kabinetidan, `note` bilan (API izohni tashlaydi, 2026-12-02). Kod
  // matnlarida nom o'zgarmas — ular API orqali, izohsiz (2026-12-04).

  @Post('templates/eskiz')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Kod SMS matnini Eskiz moderatsiyasiga yuborish' })
  async submitCodeTemplate(@Body() dto: SubmitCodeTemplateDto) {
    await this.wrapEskiz(() => this.codeTemplates.submit(dto.text));
    return { success: true };
  }

  @Post('templates/companies/eskiz')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({
    summary: 'Eskiz’da yo‘q kod matnlarining hammasini yuborish',
  })
  submitMissingCodeTemplates() {
    return this.wrapEskiz(() => this.codeTemplates.submitMissing());
  }

  /** Eskiz API xatosi — sababi bilan 503 (holat sahifasi kabi). */
  private async wrapEskiz<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      const detail = err instanceof Error ? err.message : String(err);
      throw new ServiceUnavailableException(
        detail.trim() || 'Eskiz javob bermadi — birozdan keyin urinib ko‘ring.',
      );
    }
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
    const sample = [
      ...this.samples(),
      ...(await this.codeTemplates.companySamples()).flatMap(
        (c) => c.templates,
      ),
    ].find((s) => normalizeTemplateText(s.text) === want);
    if (!sample) {
      throw new BadRequestException(
        'Faqat Cleanet shablon namunalarini sinab yuborish mumkin.',
      );
    }
    if (!toEskizMobilePhone(dto.phone)) {
      throw new BadRequestException(
        'Telefon noto‘g‘ri. Masalan: +998901234567',
      );
    }
    // Sinov qiymatlari Eskiz lotin to'plamiga keltiriladi — haqiqiy SMS
    // ham shunday ketadi (`smsPlain`).
    const values = (dto.vars ?? []).map((v) => smsPlain(v));
    if (values.some((v) => !v)) {
      throw new BadRequestException('O‘zgaruvchan qism bo‘sh bo‘lmasin.');
    }
    // Kod SMS'ida korxona nomi o'zgarmas qism — boshqa nom bilan sinash
    // uchun matn shu nom bilan qayta tuziladi (o'sha korxona matni kabi).
    const company = dto.company != null ? smsPlain(dto.company) : null;
    if (dto.company != null && !company) {
      throw new BadRequestException('Korxona nomi bo‘sh bo‘lmasin.');
    }
    const base =
      company && isCompanyFixedSmsKind(sample.kind)
        ? (codeSmsSamples(company).find((s) => s.variant === sample.variant) ??
          sample)
        : sample;
    const text = fillSmsSample(base, values);
    let sent: boolean;
    try {
      sent = await this.eskizSms.send(dto.phone, text, {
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
    return { success: true, text };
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
      ...customerSmsTemplateSamples(),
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
