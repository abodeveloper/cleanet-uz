import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThanOrEqual, Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import {
  SmsMessage,
  SmsMessageStatus,
} from '../../entities/sms-message.entity';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { EskizSmsService } from './eskiz-sms.service';
import { CustomerSmsKind, tashkentMonthStart } from './customer-sms';

/** Oylik chegarani band qiladigan holatlar (pul ketgan yoki ketayotgan). */
const COUNTED: SmsMessageStatus[] = ['pending', 'sent'];

export type SmsClaim = { id: string };

/**
 * Mijoz SMS qoidalari BITTA joyda: korxona yoqqanmi, oylik chegara,
 * takror yuborilmaslik. Kanal va sozlama ekrani shundan foydalanadi.
 */
@Injectable()
export class CustomerSmsService {
  constructor(
    @InjectRepository(SmsMessage)
    private readonly repo: Repository<SmsMessage>,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    private readonly platform: PlatformSettingsService,
    private readonly eskiz: EskizSmsService,
  ) {}

  /**
   * Yuborishdan OLDIN qator yozadi. `null` — yuborilmaydi: korxona
   * o'chirgan, oylik chegara tugagan (iz `limit` bilan qoladi) yoki shu
   * hodisa uchun SMS allaqachon bor (navbat qayta urinmoqda).
   */
  async claim(input: {
    companyId: string;
    kind: CustomerSmsKind;
    phone: string;
    orderId: string | null;
    dedupeKey: string | null;
    segments: number;
  }): Promise<SmsClaim | null> {
    const company = await this.companies.findOne({
      where: { id: input.companyId },
      select: ['id', 'customerSmsEnabled'],
    });
    if (!company?.customerSmsEnabled) return null;

    // Voz kechgan mijozga SMS YO'Q (Eskiz shartnomasi 2.6, 4.1.3). Raqam
    // asosiy yoki qo'shimcha bo'lishi mumkin — ikkalasi ham tekshiriladi.
    const optedOut = await this.repo.manager
      .getRepository(Customer)
      .createQueryBuilder('c')
      .where('c.company_id = :companyId', { companyId: input.companyId })
      .andWhere('(c.phone_number = :phone OR c.phone_number2 = :phone)', {
        phone: input.phone,
      })
      .andWhere('c.sms_opt_out = true')
      .getExists();

    const limit = await this.monthlyLimit();
    const used = limit > 0 ? await this.usedThisMonth(input.companyId) : 0;
    const status: SmsMessageStatus = optedOut
      ? 'opted_out'
      : limit > 0 && used >= limit
        ? 'limit'
        : 'pending';

    const inserted = await this.repo
      .createQueryBuilder()
      .insert()
      .into(SmsMessage)
      .values({
        companyId: input.companyId,
        kind: input.kind,
        phoneTail: input.phone.replace(/\D/g, '').slice(-4),
        status,
        segments: Math.max(1, input.segments),
        orderId: input.orderId,
        dedupeKey: input.dedupeKey,
      })
      .orIgnore()
      .returning(['id'])
      .execute();
    const id = (inserted.raw as { id?: string }[])[0]?.id;
    if (!id || status !== 'pending') return null;
    return { id };
  }

  async finish(
    claim: SmsClaim,
    status: SmsMessageStatus,
    providerId: string | null,
    error: string | null,
  ): Promise<void> {
    await this.repo.update(
      { id: claim.id },
      { status, providerId, error: error ? error.slice(0, 300) : null },
    );
  }

  async monthlyLimit(): Promise<number> {
    return this.platform.getSmsMonthlyCompanyLimit();
  }

  /** Shu oy (Toshkent) yuborilgan SMS QISMLARI — Eskiz har qismni hisoblaydi. */
  async usedThisMonth(companyId: string): Promise<number> {
    const row = await this.repo
      .createQueryBuilder('s')
      .select('COALESCE(SUM(s.segments), 0)', 'n')
      .where('s.company_id = :companyId', { companyId })
      .andWhere('s.status IN (:...st)', { st: COUNTED })
      .andWhere('s.created_at >= :from', { from: tashkentMonthStart() })
      .getRawOne<{ n: string }>();
    return Number(row?.n ?? 0);
  }

  /** Rahbar sozlamasi kartasi uchun. */
  async overview(companyId: string) {
    const company = await this.companies.findOne({
      where: { id: companyId },
      select: ['id', 'customerSmsEnabled'],
    });
    const [limit, used, platformReady, failed] = await Promise.all([
      this.monthlyLimit(),
      this.usedThisMonth(companyId),
      this.eskiz.isConfigured(),
      this.repo.count({
        where: {
          companyId,
          status: In(['failed', 'limit', 'opted_out', 'not_configured']),
          createdAt: MoreThanOrEqual(tashkentMonthStart()),
        },
      }),
    ]);
    return {
      enabled: company?.customerSmsEnabled ?? false,
      platformReady,
      limit,
      used,
      notSent: failed,
    };
  }

  async setEnabled(companyId: string, enabled: boolean) {
    await this.companies.update(
      { id: companyId },
      { customerSmsEnabled: enabled },
    );
    return this.overview(companyId);
  }
}
