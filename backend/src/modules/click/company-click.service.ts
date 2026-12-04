import { CompanyFeaturesService } from '../../common/services/company-features.service';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { TenantService } from '../../common/services/tenant.service';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { UpdateCompanyClickSettingsDto } from './dto/company-click.dto';
import { buildClickPaymentUrl } from './click.util';

export type CompanyClickConfig = {
  enabled: boolean;
  merchantId: string | null;
  serviceId: string | null;
  merchantUserId: string | null;
  secretKey: string | null;
};

/**
 * Korxona Click onlayn sozlamalari (mijoz to‘lovi).
 * Platforma obuna Click’idan alohida — pul korxona merchant hisobiga.
 */
@Injectable()
export class CompanyClickService {
  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly tenantService: TenantService,
    private readonly platformSettings: PlatformSettingsService,
    private readonly features: CompanyFeaturesService,
  ) {}

  async getSettings() {
    const company = await this.requireCompany();
    const configured = this.isConfigured(company);
    return {
      enabled: company.clickOnlineEnabled,
      merchantId: company.clickMerchantId,
      serviceId: company.clickServiceId,
      merchantUserId: company.clickMerchantUserId,
      hasSecretKey: Boolean(company.clickSecretKey?.trim()),
      configured,
      ready: company.clickOnlineEnabled && configured,
      webhookUrl: await this.buildWebhookUrl(),
    };
  }

  async updateSettings(dto: UpdateCompanyClickSettingsDto) {
    const company = await this.requireCompany();

    if (dto.enabled !== undefined) {
      if (dto.enabled && !company.clickOnlineEnabled) {
        await this.features.assert(company.id, 'click_online');
      }
      company.clickOnlineEnabled = dto.enabled;
    }
    if (dto.merchantId !== undefined) {
      company.clickMerchantId = this.normalizeOptional(dto.merchantId, 64);
    }
    if (dto.serviceId !== undefined) {
      company.clickServiceId = this.normalizeOptional(dto.serviceId, 64);
    }
    if (dto.merchantUserId !== undefined) {
      company.clickMerchantUserId = this.normalizeOptional(
        dto.merchantUserId,
        64,
      );
    }
    if (dto.clearSecret) {
      company.clickSecretKey = null;
    } else if (dto.secretKey?.trim()) {
      company.clickSecretKey = dto.secretKey.trim().slice(0, 255);
    }

    if (company.clickOnlineEnabled && !this.isConfigured(company)) {
      throw new BadRequestException(
        'Click ni yoqish uchun Merchant ID, Service ID va secret kalit kerak',
      );
    }

    await this.companyRepo.save(company);
    return this.getSettings();
  }

  /** Webhook / checkout uchun — tenant kontekstisiz ham (companyId bilan). */
  async getConfigForCompany(companyId: string): Promise<CompanyClickConfig> {
    const company = await this.companyRepo.findOne({ where: { id: companyId } });
    if (!company) {
      throw new NotFoundException('Korxona topilmadi');
    }
    return {
      enabled: company.clickOnlineEnabled,
      merchantId: company.clickMerchantId?.trim() || null,
      serviceId: company.clickServiceId?.trim() || null,
      merchantUserId: company.clickMerchantUserId?.trim() || null,
      secretKey: company.clickSecretKey?.trim() || null,
    };
  }

  async isCheckoutReady(companyId: string): Promise<boolean> {
    const cfg = await this.getConfigForCompany(companyId);
    return Boolean(
      cfg.enabled && cfg.merchantId && cfg.serviceId && cfg.secretKey,
    );
  }

  /**
   * PENDING to‘lov uchun my.click.uz havolasini qayta yig‘adi
   * (QR/nusxa modal yopilgach ham kartada ko‘rinsin).
   */
  buildPaymentUrl(params: {
    cfg: CompanyClickConfig;
    paymentId: string;
    amount: string | number;
    returnUrl?: string | null;
  }): string | null {
    const { cfg, paymentId, amount, returnUrl } = params;
    if (!cfg.merchantId || !cfg.serviceId) return null;
    return buildClickPaymentUrl({
      serviceId: cfg.serviceId,
      merchantId: cfg.merchantId,
      amount,
      merchantTransId: paymentId,
      returnUrl: returnUrl ?? null,
    });
  }

  /** service_id bo‘yicha korxona (webhook imzosidan oldin). */
  async findByServiceId(serviceId: string): Promise<Company | null> {
    const sid = String(serviceId || '').trim();
    if (!sid) return null;
    return this.companyRepo.findOne({
      where: { clickServiceId: sid, clickOnlineEnabled: true },
    });
  }

  private async requireCompany(): Promise<Company> {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.companyRepo.findOne({ where: { id: companyId } });
    if (!company) {
      throw new NotFoundException('Korxona topilmadi');
    }
    return company;
  }

  private isConfigured(company: Company): boolean {
    return Boolean(
      company.clickMerchantId?.trim() &&
        company.clickServiceId?.trim() &&
        company.clickSecretKey?.trim(),
    );
  }

  private normalizeOptional(value: string, max: number): string | null {
    const t = value.trim();
    return t ? t.slice(0, max) : null;
  }

  private async buildWebhookUrl(): Promise<string | null> {
    const base = await this.platformSettings.getPublicApiBaseUrl();
    const path = '/click/webhook';
    return base ? `${base}${path}` : path;
  }
}
