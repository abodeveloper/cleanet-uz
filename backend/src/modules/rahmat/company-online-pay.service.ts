import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { OnlinePayProvider } from '../../common/payments/online-provider';
import { Company } from '../../entities/company.entity';
import {
  CompanyClickService,
  type CompanyClickConfig,
} from '../click/company-click.service';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { ONLINE_PAY_COLUMNS, readRahmatConfig } from './company-rahmat.service';

export type PayUrlRow = {
  id: string;
  amount: string | number;
  externalProvider?: string | null;
};

/** To'liq Click kalitlari bormi (yoqilganini alohida tekshiring). */
function clickConfigured(c: Company): boolean {
  return Boolean(
    c.clickMerchantId?.trim() &&
    c.clickServiceId?.trim() &&
    c.clickSecretKey?.trim(),
  );
}

/**
 * Mijozga QAYSI onlayn to'lov chiqadi — yagona qaror. Rahmat tayyor bo'lsa Rahmat,
 * aks holda Click, aks holda hech qaysisi (egasi, 2027-01-02: «bitta tugma»).
 * Rad etilgan: ikkala tugma yonma-yon — Click Rahmat sahifasining ichida ham bor.
 */
export function pickOnlineProvider(
  company: Company | null,
  publicApiBaseUrl: string | null,
): OnlinePayProvider | null {
  if (!company) return null;
  if (
    company.rahmatOnlineEnabled &&
    publicApiBaseUrl &&
    readRahmatConfig(company)
  )
    return 'rahmat';
  if (company.clickOnlineEnabled && clickConfigured(company)) return 'click';
  return null;
}

@Injectable()
export class CompanyOnlinePayService {
  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    private readonly click: CompanyClickService,
    private readonly platformSettings: PlatformSettingsService,
  ) {}

  async provider(companyId: string): Promise<OnlinePayProvider | null> {
    const [company, base] = await Promise.all([
      this.companyRepo.findOne({
        where: { id: companyId },
        select: [...ONLINE_PAY_COLUMNS],
      }),
      this.platformSettings.getPublicApiBaseUrl(),
    ]);
    return pickOnlineProvider(company, base);
  }

  async isCheckoutReady(companyId: string): Promise<boolean> {
    return (await this.provider(companyId)) !== null;
  }

  /** Click Merchant API (yakunlanmagan to'lovni tekshirish) uchun kalitlar. */
  clickConfig(companyId: string): Promise<CompanyClickConfig> {
    return this.click.getConfigForCompany(companyId);
  }

  /**
   * To'lov havolasini yig'adi. Tizim TO'LOVNING O'ZIDAN olinadi, korxona
   * sozlamasidan emas: Rahmat yoqilgan kuni mijozda turgan Click havolasi ham
   * o'z tizimida to'lanib ketishi kerak.
   *
   * Rahmat'da havola — BIZNING manzilimiz (`RahmatPayController`), hisob mijoz
   * bosganda ochiladi. Aks holda Rahmat hisobi bir kunda eskirib, haydovchi
   * bergan QR va botdagi tugma ishlamay qolardi.
   */
  async payUrlBuilder(
    companyId: string,
  ): Promise<(row: PayUrlRow, returnUrl: string | null) => string | null> {
    const [cfg, base] = await Promise.all([
      this.click.getConfigForCompany(companyId),
      this.platformSettings.getPublicApiBaseUrl(),
    ]);
    return (row, returnUrl) =>
      row.externalProvider === 'rahmat'
        ? base
          ? `${base}/rahmat/pay/${row.id}`
          : null
        : this.click.buildPaymentUrl({
            cfg,
            paymentId: row.id,
            amount: row.amount,
            returnUrl,
          });
  }
}
