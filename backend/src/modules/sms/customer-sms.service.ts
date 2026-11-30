import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, MoreThanOrEqual, Not, Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import {
  SmsMessage,
  SmsMessageStatus,
} from '../../entities/sms-message.entity';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { EskizSmsService } from './eskiz-sms.service';
import {
  CUSTOMER_SMS_GROUP_KEYS,
  CustomerSmsGroup,
  CustomerSmsKind,
  enabledSmsGroups,
  codeSmsTestFallback,
  isValidSmsName,
  smsGroupOf,
  smsPlain,
  smsCompanyName,
  smsSenderName,
  SMS_COMPANY_MAX,
  tashkentMonthStart,
} from './customer-sms';

/** Oylik chegarani band qiladigan holatlar (pul ketgan yoki ketayotgan). */
const COUNTED: SmsMessageStatus[] = ['pending', 'sent'];

export type SmsClaim = { id: string };

/**
 * Korxonada mijoz SMS'i nima uchun ketmaydi — tartib bilan: platforma
 * o'chirgichi → super admin ruxsati → korxona o'chirgichi. `null` — ketadi.
 */
export type SmsOffReason = 'platform' | 'not_allowed' | 'company';

export type SmsPolicy = {
  off: SmsOffReason | null;
  groups: CustomerSmsGroup[];
  /** Amaldagi oylik chegara (0 — cheklanmagan). */
  limit: number;
  /** Chegara korxonaga alohida berilganmi (aks holda platformaniki). */
  limitOwn: boolean;
  /** Telegramdagi mijozga ham SMS ketadimi (aks holda faqat Telegramsizga). */
  alsoTelegram: boolean;
};

/**
 * Mijoz SMS qoidalari BITTA joyda: korxona yoqqanmi, oylik chegara,
 * takror yuborilmaslik. Kanal va sozlama ekrani shundan foydalanadi.
 */
@Injectable()
export class CustomerSmsService implements OnModuleInit {
  private readonly logger = new Logger(CustomerSmsService.name);

  onModuleInit() {
    if (codeSmsTestFallback()) {
      this.logger.warn(
        'SINOV: SMS_CODE_TEST_FALLBACK=1 — kod SMS parol tiklash matni bilan ketadi. Shablonlar tasdiqlangach .env dan olib tashlang!',
      );
    }
  }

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
    /** Mijoz Telegram boti orqali ham xabar oladi (o'sha xabar u yerga ketdi). */
    hasTelegram?: boolean;
  }): Promise<SmsClaim | null> {
    // Qoida tartibi BITTA joyda (`policy`): platforma → ruxsat → korxona →
    // tur guruhi → oylik chegara. Ataylab o'chirilgan SMS iz qoldirmaydi.
    const policy = await this.policy(input.companyId);
    if (policy.off || !policy.groups.includes(smsGroupOf(input.kind))) {
      return null;
    }
    // Telegramdagi mijozga SMS faqat korxona shuni tanlagan bo'lsa — aks
    // holda xabar botda yetib bordi, SMS pul bekorga ketardi (iz yo'q).
    if (input.hasTelegram && !policy.alsoTelegram) return null;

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

    const limit = policy.limit;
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

  /** Korxonaning SMS qoidasi — yuborish ham, sozlama ekrani ham shundan. */
  async policy(companyId: string): Promise<SmsPolicy> {
    const [platformOn, platformLimit, company] = await Promise.all([
      this.platform.isSmsEnabled(),
      this.platform.getSmsMonthlyCompanyLimit(),
      this.companies.findOne({
        where: { id: companyId },
        select: [
          'id',
          'customerSmsEnabled',
          'smsAllowed',
          'smsMonthlyLimit',
          'customerSmsGroups',
          'customerSmsAlsoTelegram',
        ],
      }),
    ]);
    const off: SmsOffReason | null = !platformOn
      ? 'platform'
      : company?.smsAllowed === false
        ? 'not_allowed'
        : !company?.customerSmsEnabled
          ? 'company'
          : null;
    const own = company?.smsMonthlyLimit;
    return {
      off,
      groups: enabledSmsGroups(company?.customerSmsGroups),
      limit: own != null ? Math.max(0, own) : platformLimit,
      limitOwn: own != null,
      alsoTelegram: company?.customerSmsAlsoTelegram === true,
    };
  }

  /**
   * Brauzerdagi Kabinetga SMS kod bilan kirish bormi: SMS ketadi va
   * «Kirish kodlari» guruhi tanlangan (Telegram orqali kirish mustaqil).
   */
  async webLoginAvailable(companyId: string): Promise<boolean> {
    const p = await this.policy(companyId);
    return !p.off && p.groups.includes('codes');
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
    const [policy, used, platformReady, failed, company, promoConsents] = await Promise.all([
      this.policy(companyId),
      this.usedThisMonth(companyId),
      this.eskiz.isConfigured(),
      this.repo.count({
        where: {
          companyId,
          status: In(['failed', 'limit', 'opted_out', 'not_configured']),
          createdAt: MoreThanOrEqual(tashkentMonthStart()),
        },
      }),
      this.companies.findOne({
        where: { id: companyId },
        select: ['id', 'name', 'smsName', 'customerSmsEnabled', 'smsAllowed', 'smsMonthlyLimit'],
      }),
      // Aksiya SMS'iga rozi mijozlar — baza o'sib borayotgani ko'rinsin.
      this.repo.manager.getRepository(Customer).count({
        where: { companyId, smsOptOut: false, promoSmsConsentAt: Not(IsNull()) },
      }),
    ]);
    return {
      enabled: company?.customerSmsEnabled ?? false,
      /** Super admin ruxsati (platforma o'chirgichidan mustaqil). */
      allowed: company?.smsAllowed !== false,
      /** Korxonaga alohida chegara; `null` — platformaniki. */
      ownLimit: company?.smsMonthlyLimit ?? null,
      platformLimit: await this.platform.getSmsMonthlyCompanyLimit(),
      platformReady,
      // Nima uchun ketmaydi — ekran shu bilan aytadi (o'chirgich tugmasi ham).
      off: policy.off,
      groups: policy.groups,
      allGroups: CUSTOMER_SMS_GROUP_KEYS,
      limit: policy.limit,
      limitOwn: policy.limitOwn,
      alsoTelegram: policy.alsoTelegram,
      /** Qisqa nom (bo'sh — asosiy nom) va SMS'da AMALDA chiqadigan nom. */
      smsName: company?.smsName ?? null,
      smsNameShown: smsCompanyName(smsSenderName(company)),
      companyName: company?.name ?? null,
      smsNameMax: SMS_COMPANY_MAX,
      used,
      notSent: failed,
      promoConsents,
      promoConsentsBySource: await this.promoConsentsBySource(companyId),
    };
  }

  /** Rozilar qayerdan kelgani (bot / Kabinet / xodim) — qaysi yo'l ishlayotgani ko'rinsin. */
  private async promoConsentsBySource(companyId: string) {
    const rows = (await this.repo.manager.query(
      `SELECT COALESCE(promo_sms_consent_source, 'staff') AS source, COUNT(*)::int AS n
         FROM customers
        WHERE company_id = $1 AND NOT sms_opt_out AND promo_sms_consent_at IS NOT NULL
        GROUP BY 1`,
      [companyId],
    )) as { source: string; n: number }[];
    const out = { bot: 0, kabinet: 0, staff: 0 };
    for (const r of rows) if (r.source in out) out[r.source as keyof typeof out] = r.n;
    return out;
  }

  async setEnabled(companyId: string, enabled: boolean) {
    if (enabled) {
      const p = await this.policy(companyId);
      if (p.off === 'not_allowed') {
        throw new BadRequestException(
          'Bu korxonada SMS Cleanet tomonidan yoqilmagan — Cleanet bilan bog‘laning.',
        );
      }
    }
    await this.companies.update(
      { id: companyId },
      { customerSmsEnabled: enabled },
    );
    return this.overview(companyId);
  }

  /**
   * SMS'dagi qisqa nom. Bo'sh — asosiy nom (uzuni qirqiladi).
   */
  async setSmsName(companyId: string, raw: string | null) {
    const name = raw?.trim() ? smsPlain(raw.trim()) : null;
    if (name && !isValidSmsName(name)) {
      throw new BadRequestException({
        message:
          'Qisqa nom 2–24 belgi bo‘lsin: lotin harflari, raqam va bo‘shliq',
        code: 'SMS_NAME_INVALID',
      });
    }
    await this.companies.update({ id: companyId }, { smsName: name });
    return this.overview(companyId);
  }

  /** Telegramdagi mijozga ham SMS yuborilsinmi (rahbar). */
  async setAlsoTelegram(companyId: string, alsoTelegram: boolean) {
    await this.companies.update(
      { id: companyId },
      { customerSmsAlsoTelegram: alsoTelegram },
    );
    return this.overview(companyId);
  }

  /** Korxona qaysi SMS guruhlarini yuboradi (rahbar). */
  async setGroups(companyId: string, groups: string[]) {
    const clean = CUSTOMER_SMS_GROUP_KEYS.filter((g) => groups.includes(g));
    await this.companies.update(
      { id: companyId },
      {
        customerSmsGroups:
          clean.length === CUSTOMER_SMS_GROUP_KEYS.length ? null : clean,
      },
    );
    return this.overview(companyId);
  }
}
