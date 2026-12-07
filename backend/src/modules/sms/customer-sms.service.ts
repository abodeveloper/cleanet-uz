import {
  smsOffReason,
  type SmsOffReason,
} from '../../common/entitlements/feature-rules';
import { CompanyAccessService } from '../../common/services/company-access.service';
import { CompanyFeaturesService } from '../../common/services/company-features.service';
import {
  inheritLimit,
  type LimitSource,
} from '../../common/entitlements/plan-features';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, MoreThanOrEqual, Not, Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import {
  SmsBilled,
  SmsMessage,
  SmsMessageStatus,
} from '../../entities/sms-message.entity';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import {
  FREE_LOGIN_CODES_MONTHLY_MAX,
  parseSmsPrice,
  promoServiceKeep,
  SERVICE_SMS_SETTLE_GIVEUP_HOURS,
  servicePayer,
  smsBillingOf,
  withMarkup,
  type SmsBilling,
} from '../sms-balance/sms-balance-rules';
import {
  serviceSmsRef,
  SmsBalanceService,
} from '../sms-balance/sms-balance.service';
import { EskizSmsService } from './eskiz-sms.service';
import {
  CUSTOMER_SMS_GROUP_KEYS,
  CustomerSmsGroup,
  CustomerSmsKind,
  enabledSmsGroups,
  isValidSmsName,
  smsGroupOf,
  smsPlain,
  smsCompanyName,
  smsSenderName,
  customerTopicSmsSamples,
  SMS_COMPANY_MAX,
  tashkentMonthStart,
} from './customer-sms';

/** Oylik chegarani band qiladigan holatlar (pul ketgan yoki ketayotgan). */
const COUNTED: SmsMessageStatus[] = ['pending', 'sent'];

/** Shuncha soatdan keyin ham `pending` qator — natijasiz qolgan (`closeStuck`). */
export const STUCK_PENDING_HOURS = 2;

/**
 * `charged` — shu SMS uchun balansdan summa band qilingan (`sms:<id>`: tekin
 * qism tugagan yoki tannarx rejimi); `finish` uni qaytaradi yoki yakunlashga
 * qoldiradi.
 */
export type SmsClaim = { id: string; companyId?: string; charged?: boolean };

/**
 * Korxonada mijoz SMS'i nima uchun ketmaydi — tartib bilan: platforma
 * o'chirgichi → super admin ruxsati → korxona o'chirgichi. `null` — ketadi.
 */
export type { SmsOffReason };

export type SmsPolicy = {
  off: SmsOffReason | null;
  groups: CustomerSmsGroup[];
  /** Tarifdagi oylik tekin qismlar (0 — cheklanmagan; tannarx rejimida 0). */
  limit: number;
  /** Chegara korxonaga alohida berilganmi (aks holda tarif yoki platforma). */
  limitOwn: boolean;
  /** Chegara qayerdan (`inheritLimit`): korxona / tarif / platforma. */
  limitSource: LimitSource;
  /** Telegramdagi mijozga ham SMS ketadimi (aks holda faqat Telegramsizga). */
  alsoTelegram: boolean;
  /** `at_cost` — tekin qism yo'q, har SMS balansdan. */
  billing: SmsBilling;
};

/**
 * Mijoz SMS qoidalari BITTA joyda: korxona yoqqanmi, oylik chegara,
 * takror yuborilmaslik. Kanal va sozlama ekrani shundan foydalanadi.
 */
@Injectable()
export class CustomerSmsService {
  private readonly logger = new Logger(CustomerSmsService.name);

  constructor(
    @InjectRepository(SmsMessage)
    private readonly repo: Repository<SmsMessage>,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    private readonly platform: PlatformSettingsService,
    private readonly eskiz: EskizSmsService,
    private readonly smsBalance: SmsBalanceService,
    private readonly access: CompanyAccessService,
    private readonly features: CompanyFeaturesService,
  ) {}

  /**
   * Yuborishdan OLDIN qator yozadi. `null` — yuborilmaydi: korxona
   * o'chirgan, tekin qism tugab balans ham yetmagan (iz `no_balance` bilan
   * qoladi) yoki shu hodisa uchun SMS allaqachon bor (navbat qayta urinmoqda).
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
    // Arxivlangan / bekor qilingan korxona mijozga SMS yubormaydi (kirish
    // kodi ham). Muddati tugaganda xizmat SMS'i ketadi — boshlangan ish
    // davom etadi (`customerChannelAccess`). `policy` ga qo'shilmadi: u
    // sozlama ekranidagi sabab (`off`) ham, obuna esa sozlama emas.
    if (!(await this.access.customerChannels(input.companyId)).serve) {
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

    // Avval tarifdagi tekin qism, u tugagach (yoki tannarx rejimida) —
    // korxona balansi (`servicePayer`, egasining qarori 2026-12-05).
    const limit = policy.limit;
    const used = limit > 0 ? await this.usedThisMonth(input.companyId) : 0;
    const payer = servicePayer({ billing: policy.billing, limit, used });
    const status: SmsMessageStatus = optedOut ? 'opted_out' : 'pending';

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
        billed: status === 'pending' && payer === 'quota' ? 'quota' : null,
      })
      .orIgnore()
      .returning(['id'])
      .execute();
    const id = (inserted.raw as { id?: string }[])[0]?.id;
    if (!id || status !== 'pending') return null;
    if (payer === 'quota') return { id };

    // Balansdan: YANGI qatorgagina (takror urinish qator yozmaydi — ikki
    // marta yechilmaydi) taxminiy narx + korxona ustamasi band qilinadi;
    // haqiqiysi `settleServiceCosts` da.
    const cfg = await this.smsBalance.configFor(input.companyId);
    const estimate = withMarkup(
      Math.max(1, input.segments) * (cfg.servicePartPrice ?? 170),
      cfg.markupPct,
    );
    const ok = await this.smsBalance.reserve(
      input.companyId,
      serviceSmsRef(id),
      estimate,
      input.kind,
    );
    if (ok) {
      await this.repo.update({ id }, { billed: 'balance' });
      return { id, companyId: input.companyId, charged: true };
    }
    // Balans yetmadi. Kirish kodi baribir ketadi (Cleanet to'laydi) — mijoz
    // Kabinetga kira olmay qolmasin (egasi 2026-12-05); oylik tormoz bilan.
    if (
      input.kind === 'login_code' &&
      (await this.freeCodesThisMonth(input.companyId)) <
        FREE_LOGIN_CODES_MONTHLY_MAX
    ) {
      await this.repo.update({ id }, { billed: 'cleanet' });
      return { id };
    }
    await this.repo.update({ id }, { status: 'no_balance' });
    return null;
  }

  /** Shu oy Cleanet to'lagan kirish kodi qismlari (`billed = cleanet`). */
  private async freeCodesThisMonth(companyId: string): Promise<number> {
    const row = await this.repo
      .createQueryBuilder('s')
      .select('COALESCE(SUM(s.segments), 0)', 'n')
      .where('s.company_id = :companyId', { companyId })
      .andWhere(`s.billed = 'cleanet'`)
      .andWhere('s.status IN (:...st)', { st: COUNTED })
      .andWhere('s.created_at >= :from', { from: tashkentMonthStart() })
      .getRawOne<{ n: string }>();
    return Number(row?.n ?? 0);
  }

  /**
   * Xizmat SMS'i shu korxonada balansdan to'lanishi mumkinmi (tannarx rejimi
   * yoki tekin qism cheklangan). Shunda aksiya xabarnomasi balansning
   * `PROMO_SERVICE_KEEP` qismini yemaydi. Cheklanmagan tekin qismli korxonada
   * zaxira kerak emas — u pul abadiy qotib qolardi.
   */
  async promoKeep(companyId: string): Promise<number> {
    const [p, paidIn] = await Promise.all([
      this.policy(companyId),
      this.smsBalance.hasPaidIn(companyId),
    ]);
    return promoServiceKeep(p, paidIn);
  }

  /**
   * `rejected` — Eskiz ANIQ rad etdi (`EskizSendRejectedError`): SMS ketmagan.
   * Balansdan band qilingan pul faqat shunda va `not_configured` da
   * qaytadi. Boshqa xato (tarmoq, 5xx) — SMS ketgan bo'lishi mumkin, Eskiz
   * pul olgan bo'lishi mumkin: taxmin yechilgan bo'lib qoladi (ustamasiz
   * rejimda qaytarilgan har SMS platformaning zarari).
   */
  async finish(
    claim: SmsClaim,
    status: SmsMessageStatus,
    providerId: string | null,
    error: string | null,
    opts?: { rejected?: boolean },
  ): Promise<void> {
    await this.repo.update(
      { id: claim.id },
      { status, providerId, error: error ? error.slice(0, 300) : null },
    );
    if (!claim.charged || !claim.companyId) return;
    if (
      status === 'not_configured' ||
      (status === 'failed' && opts?.rejected)
    ) {
      await this.smsBalance.release(claim.companyId, serviceSmsRef(claim.id));
      await this.repo.update({ id: claim.id }, { cost: '0' });
    } else if (status === 'failed') {
      await this.closeAtEstimate(claim.companyId, claim.id);
    }
  }

  /**
   * `claim` dan keyin `finish` kelmagan qatorlar (jarayon qayta ishga tushdi —
   * har deploy shunday): `pending` abadiy qolib tekin qismni band qilardi,
   * balansdan band qilingan pul «ushlab turilibdi» bo'lib qotardi, takror
   * urinishni esa `dedupe_key` to'sadi. Eskiz'ga ketgan-ketmagani noma'lum —
   * javobsiz xato (`finish` `failed`, `rejected`siz) qoidasi: taxmin yakuniy
   * narx. Rejected: pulni qaytarish — SMS ketgan bo'lsa uni platforma
   * to'lardi. `STUCK_PENDING_HOURS` Eskiz so'rovining har qanday kutishidan
   * ancha uzun.
   */
  async closeStuck(limit = 300): Promise<number> {
    const rows = (await this.repo.query(
      `UPDATE sms_messages SET status = 'failed', error = 'stuck: no result', updated_at = now()
        WHERE id IN (
          SELECT id FROM sms_messages
           WHERE status = 'pending'
             AND created_at < now() - make_interval(hours => $2)
           ORDER BY created_at LIMIT $1)
          AND status = 'pending'
      RETURNING id, company_id, billed`,
      [limit, STUCK_PENDING_HOURS],
    )) as [
      { id: string; company_id: string; billed: SmsBilled | null }[],
      number,
    ];
    const closed = rows[0] ?? [];
    for (const r of closed) {
      this.logger.warn(`Xizmat SMS natijasiz qolgan, yopildi: ${r.id}`);
      if (r.billed === 'balance') {
        await this.closeAtEstimate(r.company_id, r.id);
      }
    }
    return closed.length;
  }

  /** Narx aniqlanmaydi — band qilingan taxmin yakuniy narx bo'ladi. */
  private async closeAtEstimate(companyId: string, smsId: string) {
    const [r] = (await this.repo.query(
      `SELECT -amount AS amount FROM sms_balance_entries WHERE kind = 'reserve' AND ref = $1`,
      [serviceSmsRef(smsId)],
    )) as { amount: string }[];
    if (!r) return;
    await this.smsBalance.settle(
      companyId,
      serviceSmsRef(smsId),
      Number(r.amount),
    );
    await this.repo.update({ id: smsId }, { cost: String(Number(r.amount)) });
  }

  /**
   * Balansdan to'langan xizmat SMS'lari: Eskiz haqiqiy narxi (`status_by_id`
   * → `total_price`) + korxona ustamasi bilan yakun — farq qaytadi yoki
   * qo'shimcha yechiladi. Ustama yakunda HAM qo'llanadi (aks holda u faqat
   * taxminda qolib, yakunda qaytib ketardi). Narx faqat yakuniy holatda
   * keladi; `SERVICE_SMS_SETTLE_GIVEUP_HOURS` o'tib ham kelmasa — taxmin
   * qoladi. Rejected: har SMS'ni oylik Eskiz hisobotidan taqsimlash — Eskiz
   * hisobi hamma korxonaga umumiy.
   */
  async settleServiceCosts(limit = 300): Promise<number> {
    const rows = (await this.repo.query(
      `SELECT s.id, s.company_id, s.provider_id,
              s.created_at < now() - make_interval(hours => $2) AS give_up
         FROM sms_messages s
         JOIN sms_balance_entries r ON r.kind = 'reserve' AND r.ref = 'sms:' || s.id::text
        WHERE s.status = 'sent' AND s.cost IS NULL
          AND s.created_at < now() - interval '2 minutes'
        -- Har tekshiruv updated_at ni yangilaydi: navbat aylanadi, narxi
        -- kelmayotgan eskilar yangilarini to'smaydi.
        ORDER BY s.updated_at
        LIMIT $1`,
      [limit, SERVICE_SMS_SETTLE_GIVEUP_HOURS],
    )) as {
      id: string;
      company_id: string;
      provider_id: string | null;
      give_up: boolean;
    }[];
    let done = 0;
    const markups = new Map<string, number>();
    const markupOf = async (companyId: string) => {
      if (!markups.has(companyId)) {
        markups.set(
          companyId,
          (await this.smsBalance.configFor(companyId)).markupPct,
        );
      }
      return markups.get(companyId) as number;
    };
    for (const r of rows) {
      try {
        const raw = r.provider_id
          ? await this.eskiz.statusById(r.provider_id)
          : null;
        const price = parseSmsPrice(raw);
        if (price === null) {
          if (r.give_up || !r.provider_id) {
            // Xom javob logda — birinchi haqiqiy SMS'dan keyin shaklini tekshirish uchun.
            this.logger.warn(
              `Xizmat SMS narxi aniqlanmadi, taxmin qoldi (${r.id}): ${JSON.stringify(raw)?.slice(0, 400)}`,
            );
            await this.closeAtEstimate(r.company_id, r.id);
            done++;
          } else {
            await this.repo.update({ id: r.id }, { updatedAt: new Date() });
          }
          continue;
        }
        const cost = withMarkup(price, await markupOf(r.company_id));
        await this.smsBalance.settle(r.company_id, serviceSmsRef(r.id), cost);
        await this.repo.update(
          { id: r.id },
          { cost: String(cost), eskizCost: String(price) },
        );
        done++;
      } catch (err) {
        this.logger.warn(
          `Xizmat SMS narxi yakunlanmadi (${r.id}): ${String(err)}`,
        );
      }
    }
    return done;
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
          'smsBilling',
        ],
      }),
    ]);
    const billing = smsBillingOf(company?.smsBilling);
    // Tarifda mijoz SMS'i yo'q — «Cleanet ruxsat bermagan» bilan bir xil
    // (`not_allowed`): rahbar o'zi yoqa olmaydi.
    const off = smsOffReason({
      platformOn,
      smsAllowed:
        company?.smsAllowed !== false &&
        (await this.features.has(companyId, 'customer_sms')),
      customerSmsEnabled: company?.customerSmsEnabled,
    });
    // Korxona → tarif → platforma; tannarx rejimida chegara yo'q (tormoz — balans).
    const inherited = inheritLimit(
      company?.smsMonthlyLimit,
      (await this.features.limits(companyId)).smsMonthlyLimit,
    );
    return {
      off,
      groups: enabledSmsGroups(company?.customerSmsGroups),
      limit: billing === 'at_cost' ? 0 : (inherited.value ?? platformLimit),
      limitOwn: inherited.source === 'company',
      limitSource: inherited.source,
      alsoTelegram: company?.customerSmsAlsoTelegram === true,
      billing,
    };
  }

  /**
   * SMS xabarnoma (promo) nega yopiq: avval mijoz SMS'i qoidasi, keyin tarif
   * (`promo_sms` — alohida imkoniyat). Bo'lim, jo'natma va yuboruvchi shundan.
   */
  async promoOff(companyId: string): Promise<SmsOffReason | null> {
    // Rahbar buyurtma SMS'larini o'chirgani (`company`) aksiyani yopmaydi
    // (owner 2026-12-06): aksiya — rozilik, balans va tarifga bog'liq.
    // Platforma o'chirgichi va Cleanet ruxsati esa ikkalasiga ham ustun.
    const off = (await this.policy(companyId)).off;
    if (off && off !== 'company') return off;
    return (await this.features.has(companyId, 'promo_sms'))
      ? null
      : 'not_allowed';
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
    const [policy, used, platformReady, failed, company, promoConsents] =
      await Promise.all([
        this.policy(companyId),
        this.usedThisMonth(companyId),
        this.eskiz.isConfigured(),
        this.repo.count({
          where: {
            companyId,
            status: In([
              'failed',
              'limit',
              'opted_out',
              'not_configured',
              'no_balance',
            ]),
            createdAt: MoreThanOrEqual(tashkentMonthStart()),
          },
        }),
        this.companies.findOne({
          where: { id: companyId },
          select: [
            'id',
            'name',
            'smsName',
            'customerSmsEnabled',
            'smsAllowed',
            'smsMonthlyLimit',
            'telegramBotToken',
            'telegramBotUsername',
          ],
        }),
        // Aksiya SMS'iga rozi mijozlar — baza o'sib borayotgani ko'rinsin.
        this.repo.manager.getRepository(Customer).count({
          where: {
            companyId,
            smsOptOut: false,
            promoSmsConsentAt: Not(IsNull()),
          },
        }),
      ]);
    return {
      enabled: company?.customerSmsEnabled ?? false,
      /** Super admin ruxsati (platforma o'chirgichidan mustaqil). */
      allowed: company?.smsAllowed !== false,
      /** Korxonaga alohida chegara; `null` — platformaniki. */
      ownLimit: company?.smsMonthlyLimit ?? null,
      platformLimit: await this.platform.getSmsMonthlyCompanyLimit(),
      /** Tarif chegarasi; `null` — tarif bermagan (platformaniki). */
      planLimit: (await this.features.limits(companyId)).smsMonthlyLimit,
      platformReady,
      // Nima uchun ketmaydi — ekran shu bilan aytadi (o'chirgich tugmasi ham).
      off: policy.off,
      groups: policy.groups,
      allGroups: CUSTOMER_SMS_GROUP_KEYS,
      limit: policy.limit,
      limitOwn: policy.limitOwn,
      limitSource: policy.limitSource,
      alsoTelegram: policy.alsoTelegram,
      billing: policy.billing,
      /** Korxona SMS balansi — tekin qism tugagach xizmat SMS'i ham shundan. */
      balance: await this.smsBalance.balance(companyId),
      /** Shu oy balans yetmagani uchun ketmaganlar. */
      noBalance: await this.repo.count({
        where: {
          companyId,
          status: 'no_balance',
          createdAt: MoreThanOrEqual(tashkentMonthStart()),
        },
      }),
      /** Shu oy kim hisobidan ketgani (qismlar): tekin / balans / Cleanet. */
      paidBy: await this.paidByThisMonth(companyId),
      /** Shu oy ketmaganlar — sabab bo'yicha (rahbar «nega?» ni ko'radi). */
      notSentBy: await this.notSentByThisMonth(companyId),
      /** Qisqa nom (bo'sh — asosiy nom) va SMS'da AMALDA chiqadigan nom. */
      smsName: company?.smsName ?? null,
      smsNameShown: smsCompanyName(smsSenderName(company)),
      companyName: company?.name ?? null,
      smsNameMax: SMS_COMPANY_MAX,
      used,
      notSent: failed,
      promoConsents,
      promoConsentsBySource: await this.promoConsentsBySource(companyId),
      /**
       * «Avtomatik xabarlar» dagi Telegram kartasi: mijoz boti ulanganmi va
       * nechta faol mijoz botda (`telegramChatId` — xabar shu bilan ketadi).
       * Token javobga KETMAYDI — faqat bor/yo'q.
       */
      telegram: {
        botConnected: Boolean(company?.telegramBotToken),
        botUsername: company?.telegramBotUsername ?? null,
        ...(await this.telegramReach(companyId)),
      },
      /** Har mijoz mavzusi uchun haqiqiy SMS matni namunasi (korxona nomi bilan). */
      samples: customerTopicSmsSamples(smsSenderName(company)),
    };
  }

  private async telegramReach(companyId: string) {
    const [row] = (await this.repo.manager.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE telegram_chat_id IS NOT NULL)::int AS in_bot
         FROM customers
        WHERE company_id = $1 AND is_active = true`,
      [companyId],
    )) as { total: number; in_bot: number }[];
    return { customers: row?.total ?? 0, inBot: row?.in_bot ?? 0 };
  }

  /**
   * Super admin kartasi: rahbar ko'radiganining ustiga ustama (korxonaniki
   * va platformaniki) — rahbar javobida foiz yo'q.
   */
  async adminOverview(companyId: string) {
    const [view, cfg, platformCfg, platformPromoMax, own] = await Promise.all([
      this.overview(companyId),
      this.smsBalance.configFor(companyId),
      this.platform.getSmsBalanceConfig(),
      this.platform.getPromoMonthlyMax(),
      this.companies.findOne({
        where: { id: companyId },
        select: ['id', 'smsPromoMonthlyMax'],
      }),
    ]);
    return {
      ...view,
      markupPct: cfg.markupPct,
      ownMarkupPct: cfg.ownMarkupPct,
      platformMarkupPct: platformCfg.markupPct,
      /** Bir mijozga 30 kunda xabarnoma SMS'i: korxonaniki (`null` — umumiy) va umumiy. */
      ownPromoMax: own?.smsPromoMonthlyMax ?? null,
      platformPromoMax,
    };
  }

  private async notSentByThisMonth(companyId: string) {
    const rows = (await this.repo
      .createQueryBuilder('s')
      .select('s.status', 'status')
      .addSelect('COUNT(*)::int', 'n')
      .where('s.company_id = :companyId', { companyId })
      .andWhere('s.status IN (:...st)', {
        st: ['failed', 'limit', 'opted_out', 'not_configured', 'no_balance'],
      })
      .andWhere('s.created_at >= :from', { from: tashkentMonthStart() })
      .groupBy('s.status')
      .getRawMany()) as { status: SmsMessageStatus; n: number }[];
    return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]));
  }

  private async paidByThisMonth(companyId: string) {
    const rows = (await this.repo
      .createQueryBuilder('s')
      .select('s.billed', 'billed')
      .addSelect('COALESCE(SUM(s.segments), 0)', 'n')
      .where('s.company_id = :companyId', { companyId })
      .andWhere('s.status IN (:...st)', { st: COUNTED })
      .andWhere('s.created_at >= :from', { from: tashkentMonthStart() })
      .groupBy('s.billed')
      .getRawMany()) as { billed: SmsBilled | null; n: string }[];
    const out = { quota: 0, balance: 0, cleanet: 0 };
    for (const r of rows) if (r.billed) out[r.billed] = Number(r.n);
    return out;
  }

  /** Rozilar qayerdan kelgani (bot / Kabinet / xodim) — qaysi yo'l ishlayotgani ko'rinsin. */
  async promoConsentsBySource(companyId: string) {
    const rows = (await this.repo.manager.query(
      `SELECT COALESCE(promo_sms_consent_source, 'staff') AS source, COUNT(*)::int AS n
         FROM customers
        WHERE company_id = $1 AND NOT sms_opt_out AND promo_sms_consent_at IS NOT NULL
        GROUP BY 1`,
      [companyId],
    )) as { source: string; n: number }[];
    const out = { bot: 0, kabinet: 0, staff: 0 };
    for (const r of rows)
      if (r.source in out) out[r.source as keyof typeof out] = r.n;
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
