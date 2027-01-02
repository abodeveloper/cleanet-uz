import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  CompanyEntitlements,
  EntitlementInput,
  resolveEntitlements,
} from '../../common/entitlements/company-entitlements';
import { COMPANY_FEATURES } from '../../common/entitlements/features';
import { CompanyAccessService } from '../../common/services/company-access.service';
import { CompanyFeaturesService } from '../../common/services/company-features.service';
import { sanitizeCustomerBotSettings } from '../../common/settings/customer-bot';
import { Company } from '../../entities/company.entity';
import { companyHasCustomerBot } from '../companies/company-telegram.util';
import { readRahmatConfig } from '../rahmat/company-rahmat.service';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { enabledSmsGroups } from '../sms/customer-sms';

/**
 * `resolveEntitlements` uchun ma'lumot yig'adi. ATAYLAB alohida modul va o'z
 * arzon o'qishlari: SMS, yuz, Meta servislarini bu yerga ulash modul
 * aylanasini yasardi (`sms-alerts` shu sababdan alohida). Sirlar (token,
 * kalit) o'qilsa ham tashqariga faqat bor/yo'q bo'lib chiqadi.
 */
@Injectable()
export class CompanyEntitlementsService {
  constructor(
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    @InjectDataSource() private readonly db: DataSource,
    private readonly platform: PlatformSettingsService,
    private readonly access: CompanyAccessService,
    private readonly features: CompanyFeaturesService,
  ) {}

  async forCompany(companyId: string): Promise<CompanyEntitlements> {
    return resolveEntitlements(await this.input(companyId));
  }

  async input(companyId: string): Promise<EntitlementInput> {
    const company = await this.companies.findOne({
      where: { id: companyId },
      select: [
        'id',
        'planCode',
        'aiEnabled',
        'smsAllowed',
        'customerSmsEnabled',
        'customerSmsGroups',
        'telegramBotToken',
        'telegramBotUsername',
        'customerBotSettings',
        'instagramAiEnabled',
        'faceLoginRequired',
        'attendanceEnabled',
        'telephonyEnabled',
        'clickOnlineEnabled',
        'clickMerchantId',
        'clickServiceId',
        'clickSecretKey',
        'rahmatOnlineEnabled',
        'rahmatApplicationId',
        'rahmatSecretKey',
        'rahmatStoreId',
        'rahmatMxik',
        'rahmatPackageCode',
        'rahmatVatPercent',
      ],
    });
    if (!company) throw new NotFoundException('Korxona topilmadi');
    // Platforma sozlamasi KETMA-KET: `getOrCreate` bo'sh jadvalda parallel
    // chaqirilsa qatorni ikki marta yaratadi (birinchisidan keyin keshlanadi).
    const smsEnabled = await this.platform.isSmsEnabled();
    const meta = await this.platform.getMetaConfig();
    const [channels, instagram] = await Promise.all([
      this.access.customerChannels(companyId),
      this.db.query(
        `SELECT 1 FROM company_instagram_accounts
          WHERE company_id = $1 AND disconnected_at IS NULL LIMIT 1`,
        [companyId],
      ) as Promise<unknown[]>,
    ]);
    const bot = sanitizeCustomerBotSettings(company.customerBotSettings);
    return {
      // `null` — cheklovsiz (platforma korxonasi): hamma funksiya ochiq.
      plan: (await this.features.access(companyId)) ?? {
        code: company.planCode,
        features: COMPANY_FEATURES,
        overrides: {},
      },
      channels,
      platform: {
        smsEnabled,
        instagramApp: Boolean(meta.appId && meta.appSecret),
      },
      company: {
        aiEnabled: company.aiEnabled,
        smsAllowed: company.smsAllowed,
        customerSmsEnabled: company.customerSmsEnabled,
        smsLoginCodes: enabledSmsGroups(company.customerSmsGroups).includes(
          'codes',
        ),
        botConfigured: companyHasCustomerBot(company),
        botOrdering: bot.ordering,
        botAiEnabled: bot.ai.enabled,
        instagramConnected: instagram.length > 0,
        instagramAiEnabled: company.instagramAiEnabled,
        faceLoginRequired: company.faceLoginRequired,
        attendanceEnabled: company.attendanceEnabled,
        telephonyEnabled: company.telephonyEnabled,
        clickOnlineEnabled: company.clickOnlineEnabled || company.rahmatOnlineEnabled,
        // Bitta huquq — «onlayn to'lov»: yoqilgan tizimning kalitlari to'liqmi.
        clickConfigured:
          (company.rahmatOnlineEnabled && readRahmatConfig(company) !== null) ||
          Boolean(
            company.clickMerchantId?.trim() &&
            company.clickServiceId?.trim() &&
            company.clickSecretKey?.trim(),
          ),
      },
    };
  }
}
