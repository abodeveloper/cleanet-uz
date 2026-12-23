import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PlatformTenantService } from '../../common/services/platform-tenant.service';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { PROMO_SMS_SETTLE_AFTER_HOURS } from '../promo-sms/promo-sms-rules';
import { markupFor, money } from '../sms-balance/sms-balance-rules';
import { SERVICE_SENDS_SQL } from '../sms-balance/sms-balance.service';
import { tashkentMonthStart } from '../sms/customer-sms';
import { CustomerSmsService } from '../sms/customer-sms.service';
import { EskizSmsService } from '../sms/eskiz-sms.service';
import { SmsAlertsService } from './sms-alerts.service';
import { parseEskizMonths, smsProfit, type EskizMonth } from './sms-profit';

/** Eskiz oylik hisobotini kutish chegarasi — sahifa Eskiz'ga osilib qolmasin. */
const ESKIZ_REPORT_TIMEOUT_MS = 8_000;
/** Joriy yil hisoboti shuncha vaqt keshda (o'tgan yillar o'zgarmaydi — 1 kun). */
const ESKIZ_REPORT_TTL_MS = 5 * 60_000;

/** `YYYY-MM` dan bir oy oldingi. */
function prevMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** Ketmagan holatlar — korxona sahifasidagi «Ketmadi» bilan bir ro'yxat. */
const NOT_SENT = [
  'failed',
  'limit',
  'opted_out',
  'not_configured',
  'no_balance',
];

type CompanyRow = {
  id: string;
  name: string;
  is_active: boolean;
  balance: string;
  topped: string;
  gift: string;
  last_topup: Date | null;
  service_spent: string;
  used: number;
  paid_balance: number;
  paid_cleanet: number;
  not_sent: number;
  no_balance: number;
  promo_sends: number;
  promo_spent: string;
  promo_held: string;
  topped_month: string;
  topups_month: number;
  sms_markup_pct: number | null;
  svc_charged_known: string;
  svc_eskiz_known: string;
  svc_charged_est: string;
  promo_charged_known: string;
  promo_eskiz_known: string;
  promo_charged_est: string;
};

/** `YYYY-MM` → Toshkent oyining boshi va keyingi oy boshi (UTC). */
function monthBounds(month: string): [Date, Date] {
  const [y, m] = month.split('-').map(Number);
  const shift = 5 * 3_600_000;
  return [
    new Date(Date.UTC(y, m - 1, 1) - shift),
    new Date(Date.UTC(y, m, 1) - shift),
  ];
}

/**
 * Cleanet daromadi = yechilgan − Eskiz tannarxi. Tannarx yakunda yozilgan
 * (`eskiz_cost`); yozilmagan qatorda (2026-12-07 dan oldin yoki narx
 * aniqlanmagan) — korxona ustamasidan taxmin, `approx` bilan.
 */
export function smsRevenue(input: {
  chargedKnown: number;
  eskizKnown: number;
  chargedEst: number;
  markupPct: number;
}) {
  const eskizEst = input.chargedEst / (1 + Math.max(0, input.markupPct) / 100);
  const eskiz = input.eskizKnown + eskizEst;
  return {
    charged: input.chargedKnown + input.chargedEst,
    eskiz: Math.round(eskiz),
    revenue: Math.round(input.chargedKnown + input.chargedEst - eskiz),
    approx: input.chargedEst > 0,
  };
}

export type PlatformSmsCompany = {
  id: string;
  name: string;
  archived: boolean;
  smsOff: Awaited<ReturnType<CustomerSmsService['policy']>>['off'];
  billing: Awaited<ReturnType<CustomerSmsService['policy']>>['billing'];
  balance: number;
  toppedUp: number;
  gift: number;
  lastTopupAt: Date | null;
  month: {
    parts: number;
    partsFromBalance: number;
    partsCleanet: number;
    partsFree: number;
    freeLimit: number;
    serviceSpent: number;
    promoSends: number;
    promoSpent: number;
    promoHeld: number;
    spent: number;
    notSent: number;
    noBalance: number;
    toppedUp: number;
    /** Cleanet daromadi (yechilgan − Eskiz tannarxi), yakunlanganlardan. */
    revenue: number;
    revenueApprox: boolean;
  };
};

/**
 * Super admin «SMS xizmati» (owner 2026-12-06: «javobgarlik bo'ynimda, mening
 * hisobimdan ketyapti» — kimda qancha balans, qancha to'ldirgan, qancha
 * ishlatgan). Bu tab pulga tegmaydi (to'ldirish — «To'ldirishlar», qoidalar —
 * «Sozlamalar»). Har raqam korxona rahbari «SMS → Hisob» da
 * ko'radigani bilan BIR qoida: balans = ledger yig'indisi, buyurtma SMS'i —
 * `sms:%` qatorlari, xabarnoma — jo'natma `cost` + narxi aniqlanmaganining
 * `reserved`i, SMS soni — `pending|sent` qismlari. Platforma jami va Eskiz —
 * `eskizHealth` (bitta manba; «SMS sozlamalari» dagi hukm ham shundan).
 *
 * Pul raqamlari bitta guruhlangan so'rovda; faqat tekin chegara korxona
 * boshiga `policy()` dan — tarif va korxona sozlamasi birlashgan joy
 * (`freePartsLeft` ham shunday). Chegara — HOZIRGI qoida: o'tgan oyni
 * ko'rganda ham shu (tarif o'zgargan bo'lsa farq qiladi). Cleanet'ning o'z
 * korxonasi chiqmaydi; arxivdagi korxona — faqat puli yoki shu oy harakati bo'lsa.
 *
 * Cleanet daromadi ko'rsatiladi (owner 2026-12-07, birinchi qaror bekor) —
 * `smsRevenue`. Tekin SMS'ning Cleanet'ga narxi — «taxminan» (qism × bir
 * qism narxi, `freeLeftCost` kabi).
 */
@Injectable()
export class PlatformSmsOverviewService {
  constructor(
    private readonly db: DataSource,
    private readonly alerts: SmsAlertsService,
    private readonly customerSms: CustomerSmsService,
    private readonly platform: PlatformSettingsService,
    @Optional() private readonly platformTenant?: PlatformTenantService,
    @Optional() private readonly eskiz?: EskizSmsService,
  ) {}

  private readonly eskizYears = new Map<
    number,
    { at: number; data: Map<string, EskizMonth> }
  >();

  /**
   * Eskiz'ning oylik haqiqiy sarfi (`total-by-month`). Kesh: joriy yil 5
   * daqiqa, o'tgan yil 1 kun. Xato yoki kutish oshsa — `null` (blok o'z
   * taxmini bilan «≈» chiqadi, sahifa yiqilmaydi).
   */
  private async eskizMonth(month: string): Promise<EskizMonth | null> {
    if (!this.eskiz) return null;
    const year = Number(month.slice(0, 4));
    const thisYear = new Date(Date.now() + 5 * 3_600_000).getUTCFullYear();
    const ttl = year < thisYear ? 24 * 3_600_000 : ESKIZ_REPORT_TTL_MS;
    let hit = this.eskizYears.get(year);
    if (!hit || Date.now() - hit.at > ttl) {
      const raw = await Promise.race([
        this.eskiz.totalByMonth(year).catch(() => null),
        new Promise<null>((r) =>
          setTimeout(() => r(null), ESKIZ_REPORT_TIMEOUT_MS),
        ),
      ]);
      const data = parseEskizMonths(raw);
      if (!data) return null;
      hit = { at: Date.now(), data };
      this.eskizYears.set(year, hit);
    }
    return hit.data.get(month) ?? { total: 0, ad: 0, service: 0, parts: 0 };
  }

  /**
   * Bir oyning foyda qismlari (`smsProfit`). Korxona qatorlari bilan BIR
   * qoida: yechilgan — yakunlangan `cost`, tannarx — `eskiz_cost` yoki
   * korxona ustamasidan taxmin (`markupFor` ning SQL ko'rinishi), tekin —
   * `pending|sent` qismlari (balans va Cleanet'dan tashqari).
   */
  async profitFor(month: string) {
    const [from, to] = monthBounds(month);
    const cfg = await this.platform.getSmsBalanceConfig();
    const [[row], eskiz] = await Promise.all([
      this.db.query<
        {
          charged: string;
          charged_eskiz: string;
          est: number;
          free_parts: number;
          code_parts: number;
          pending_eskiz: string;
          pending_held: string;
          gift: string;
          click: string;
        }[]
      >(
        `WITH co AS (
           SELECT id, GREATEST(COALESCE(sms_markup_pct,
                    CASE WHEN sms_billing = 'at_cost' THEN 0 ELSE $3::numeric END), 0) AS mk
             FROM companies),
         s AS (
           SELECT COALESCE(SUM(m.cost) FILTER (WHERE m.billed = 'balance' AND m.cost IS NOT NULL), 0) AS charged,
                  COALESCE(SUM(COALESCE(m.eskiz_cost, m.cost / (1 + co.mk / 100.0)))
                           FILTER (WHERE m.billed = 'balance' AND m.cost IS NOT NULL), 0) AS charged_eskiz,
                  COUNT(*) FILTER (WHERE m.billed = 'balance' AND m.cost > 0 AND m.eskiz_cost IS NULL)::int AS est,
                  COALESCE(SUM(m.segments) FILTER (WHERE m.status IN ('pending', 'sent')
                           AND m.billed IS DISTINCT FROM 'balance' AND m.billed IS DISTINCT FROM 'cleanet'), 0)::int AS free_parts,
                  COALESCE(SUM(m.segments) FILTER (WHERE m.status IN ('pending', 'sent') AND m.billed = 'cleanet'), 0)::int AS code_parts
             FROM sms_messages m JOIN co ON co.id = m.company_id
            WHERE m.created_at >= $1 AND m.created_at < $2),
         p AS (
           SELECT COALESCE(SUM(c.cost) FILTER (WHERE c.cost IS NOT NULL), 0) AS charged,
                  COALESCE(SUM(COALESCE(c.eskiz_cost, c.cost / (1 + co.mk / 100.0)))
                           FILTER (WHERE c.cost IS NOT NULL), 0) AS charged_eskiz,
                  COUNT(*) FILTER (WHERE c.cost > 0 AND c.eskiz_cost IS NULL)::int AS est,
                  COALESCE(SUM(c.reserved / (1 + co.mk / 100.0))
                           FILTER (WHERE c.cost IS NULL AND c.status IN ('sending', 'sent')), 0) AS pending_eskiz,
                  COALESCE(SUM(c.reserved) FILTER (WHERE c.cost IS NULL AND c.status IN ('sending', 'sent')), 0) AS pending_held
             FROM promo_sms_campaigns c JOIN co ON co.id = c.company_id
            WHERE c.started_at >= $1 AND c.started_at < $2)
         SELECT s.charged + p.charged AS charged,
                s.charged_eskiz + p.charged_eskiz AS charged_eskiz,
                s.est + p.est AS est, s.free_parts, s.code_parts,
                p.pending_eskiz, p.pending_held,
                (SELECT COALESCE(SUM(amount), 0) FROM sms_balance_entries
                  WHERE kind = 'gift' AND created_at >= $1 AND created_at < $2) AS gift,
                (SELECT COALESCE(SUM(amount), 0) FROM sms_topups
                  WHERE method = 'click' AND status = 'paid' AND paid_at >= $1 AND paid_at < $2) AS click
           FROM s, p`,
        [from, to, cfg.markupPct],
      ),
      this.eskizMonth(month),
    ]);
    const profit = smsProfit({
      charged: money(row?.charged),
      chargedEskiz: Number(row?.charged_eskiz ?? 0),
      chargedApprox: Number(row?.est ?? 0) > 0,
      freeParts: Number(row?.free_parts ?? 0),
      codeParts: Number(row?.code_parts ?? 0),
      servicePartPrice: cfg.servicePartPrice ?? 170,
      eskizTotal: eskiz?.total ?? null,
      pendingEskiz: Number(row?.pending_eskiz ?? 0),
      pendingHeld: money(row?.pending_held),
      gift: money(row?.gift),
      clickTopups: money(row?.click),
      clickFeePct: cfg.clickFeePct ?? null,
    });
    /** Eskiz hisobotidagi qismlar soni (xodim va sinov SMS'lari ham ichida). */
    return { ...profit, eskizParts: eskiz?.parts ?? null };
  }

  async overview(month?: string, now = new Date()) {
    const [from, to] = month
      ? monthBounds(month)
      : monthBounds(
          new Date(tashkentMonthStart(now).getTime() + 5 * 3_600_000)
            .toISOString()
            .slice(0, 7),
        );
    const period = new Date(from.getTime() + 5 * 3_600_000)
      .toISOString()
      .slice(0, 7);
    const [rows, health, cfg, stuck, unsettled, profit, profitPrev] =
      await Promise.all([
        this.db.query<CompanyRow[]>(
          `WITH e AS (
           SELECT company_id,
                  SUM(amount) AS balance,
                  SUM(amount) FILTER (WHERE kind = 'topup') AS topped,
                  SUM(amount) FILTER (WHERE kind = 'gift') AS gift,
                  MAX(created_at) FILTER (WHERE kind = 'topup') AS last_topup,
                  SUM(amount) FILTER (WHERE kind = 'topup' AND created_at >= $1 AND created_at < $3) AS topped_month,
                  COUNT(*) FILTER (WHERE kind = 'topup' AND created_at >= $1 AND created_at < $3)::int AS topups_month
             FROM sms_balance_entries GROUP BY company_id),
         sv AS (
           SELECT company_id, SUM(spent) AS service_spent
             FROM (${SERVICE_SENDS_SQL}) s WHERE at >= $1 AND at < $3 GROUP BY company_id),
         m AS (
           SELECT company_id,
                  COALESCE(SUM(segments) FILTER (WHERE status IN ('pending', 'sent')), 0)::int AS used,
                  COALESCE(SUM(segments) FILTER (WHERE status IN ('pending', 'sent') AND billed = 'balance'), 0)::int AS paid_balance,
                  COALESCE(SUM(segments) FILTER (WHERE status IN ('pending', 'sent') AND billed = 'cleanet'), 0)::int AS paid_cleanet,
                  COUNT(*) FILTER (WHERE status = ANY($2))::int AS not_sent,
                  COUNT(*) FILTER (WHERE status = 'no_balance')::int AS no_balance,
                  COALESCE(SUM(cost) FILTER (WHERE billed = 'balance' AND cost IS NOT NULL AND eskiz_cost IS NOT NULL), 0) AS charged_known,
                  COALESCE(SUM(eskiz_cost) FILTER (WHERE billed = 'balance' AND cost IS NOT NULL), 0) AS eskiz_known,
                  COALESCE(SUM(cost) FILTER (WHERE billed = 'balance' AND cost IS NOT NULL AND eskiz_cost IS NULL), 0) AS charged_est
             FROM sms_messages WHERE created_at >= $1 AND created_at < $3 GROUP BY company_id),
         p AS (
           SELECT company_id,
                  COUNT(*)::int AS promo_sends,
                  COALESCE(SUM(cost), 0) AS promo_spent,
                  COALESCE(SUM(reserved) FILTER (WHERE cost IS NULL AND status IN ('sending', 'sent')), 0) AS promo_held,
                  COALESCE(SUM(cost) FILTER (WHERE cost IS NOT NULL AND eskiz_cost IS NOT NULL), 0) AS charged_known,
                  COALESCE(SUM(eskiz_cost) FILTER (WHERE cost IS NOT NULL), 0) AS eskiz_known,
                  COALESCE(SUM(cost) FILTER (WHERE cost IS NOT NULL AND eskiz_cost IS NULL), 0) AS charged_est
             FROM promo_sms_campaigns WHERE started_at >= $1 AND started_at < $3 GROUP BY company_id)
         SELECT c.id, c.name, c.is_active, c.sms_markup_pct,
                COALESCE(m.charged_known, 0) AS svc_charged_known, COALESCE(m.eskiz_known, 0) AS svc_eskiz_known,
                COALESCE(m.charged_est, 0) AS svc_charged_est,
                COALESCE(p.charged_known, 0) AS promo_charged_known, COALESCE(p.eskiz_known, 0) AS promo_eskiz_known,
                COALESCE(p.charged_est, 0) AS promo_charged_est,
                COALESCE(e.balance, 0) AS balance, COALESCE(e.topped, 0) AS topped,
                COALESCE(e.gift, 0) AS gift, e.last_topup,
                COALESCE(sv.service_spent, 0) AS service_spent,
                COALESCE(e.topped_month, 0) AS topped_month, COALESCE(e.topups_month, 0) AS topups_month,
                COALESCE(m.used, 0) AS used, COALESCE(m.paid_balance, 0) AS paid_balance,
                COALESCE(m.paid_cleanet, 0) AS paid_cleanet, COALESCE(m.not_sent, 0) AS not_sent,
                COALESCE(m.no_balance, 0) AS no_balance,
                COALESCE(p.promo_sends, 0) AS promo_sends, COALESCE(p.promo_spent, 0) AS promo_spent,
                COALESCE(p.promo_held, 0) AS promo_held
           FROM companies c
           LEFT JOIN e ON e.company_id = c.id
           LEFT JOIN sv ON sv.company_id = c.id
           LEFT JOIN m ON m.company_id = c.id
           LEFT JOIN p ON p.company_id = c.id
          ORDER BY c.name`,
          [from, NOT_SENT, to],
        ),
        this.alerts.eskizHealth(),
        this.platform.getSmsBalanceConfig(),
        // Click to'lovni boshlagan, tasdiq kelmagan — mijozdan pul olingan bo'lishi mumkin.
        this.db.query<{ n: number }[]>(
          `SELECT COUNT(*)::int AS n FROM sms_topups WHERE status = 'pending' AND external_prepare_id IS NOT NULL`,
        ),
        // Yakun vaqti o'tgan, lekin Eskiz narxi tanilmagan xabarnomalar — pul
        // korxona balansida «ushlab turilibdi» qotib turibdi; o'zi yechilmaydi
        // (taxminni yechib qo'yish rad etildi: aksiya taxmini ataylab baland).
        // Super admin Eskiz kabinetida tekshiradi (`settle_raw` — xom javob).
        this.db.query<{ n: number; held: string }[]>(
          `SELECT COUNT(*)::int AS n, COALESCE(SUM(reserved), 0) AS held
           FROM promo_sms_campaigns
          WHERE status IN ('sent', 'cancelled') AND settled_at IS NULL AND reserved > 0
            AND finished_at < now() - make_interval(hours => $1)`,
          [PROMO_SMS_SETTLE_AFTER_HOURS + 2],
        ),
        this.profitFor(period),
        // O'tgan oy bilan solishtirish uchun (xulosa jumlasi).
        this.profitFor(prevMonth(period)),
      ]);
    const platformIds = new Set((await this.platformTenant?.getIds()) ?? []);

    const companies: PlatformSmsCompany[] = [];
    for (const r of rows) {
      if (platformIds.has(r.id)) continue;
      const balance = money(r.balance);
      const active =
        r.used > 0 || r.promo_sends > 0 || Number(r.topups_month) > 0;
      if (!r.is_active && balance === 0 && !active) continue;
      const policy = await this.customerSms.policy(r.id);
      const service = money(r.service_spent);
      const promoSpent = money(r.promo_spent);
      const promoHeld = money(r.promo_held);
      const markup = markupFor(policy.billing, cfg.markupPct, r.sms_markup_pct);
      const rev = smsRevenue({
        chargedKnown: money(r.svc_charged_known) + money(r.promo_charged_known),
        eskizKnown: money(r.svc_eskiz_known) + money(r.promo_eskiz_known),
        chargedEst: money(r.svc_charged_est) + money(r.promo_charged_est),
        markupPct: markup,
      });
      companies.push({
        id: r.id,
        name: r.name,
        archived: !r.is_active,
        /** Mijozga buyurtma SMS'i: `null` — ketyapti, aks holda nega yo'q. */
        smsOff: policy.off,
        billing: policy.billing,
        balance,
        toppedUp: money(r.topped),
        gift: money(r.gift),
        lastTopupAt: r.last_topup,
        month: {
          /** Buyurtma SMS'lari: qismlar — jami, balansdan, Cleanet hisobidan, tekin. */
          parts: r.used,
          partsFromBalance: r.paid_balance,
          partsCleanet: r.paid_cleanet,
          // Tekin = jami − balansdan − Cleanet (korxona sahifasidagi `SmsMonthCard` qoidasi).
          partsFree: Math.max(0, r.used - r.paid_balance - r.paid_cleanet),
          freeLimit: policy.billing === 'at_cost' ? 0 : policy.limit,
          serviceSpent: service,
          promoSends: r.promo_sends,
          promoSpent,
          promoHeld,
          spent: service + promoSpent + promoHeld,
          notSent: r.not_sent,
          noBalance: r.no_balance,
          toppedUp: money(r.topped_month),
          revenue: rev.revenue,
          revenueApprox: rev.approx,
        },
      });
    }

    const sum = (f: (c: PlatformSmsCompany) => number) =>
      companies.reduce((s, c) => s + f(c), 0);
    const freeParts = sum((c) => c.month.partsFree + c.month.partsCleanet);
    return {
      /** Ko'rsatilayotgan oy (`YYYY-MM`). Balans va Eskiz — doim hozirgi holat. */
      period,
      /** Sof foyda va uning qatorlari (`smsProfit`); `prev` — o'tgan oy. */
      profit: { ...profit, prev: profitPrev },
      eskiz: health.eskiz,
      reserve: health.reserve,
      /** Korxonalar balansi jami (manfiylar nol) — `eskizHealth` bilan bir. */
      prepaidTotal: health.prepaidTotal,
      prepaidCompanies: health.prepaidCompanies,
      shortfall: health.shortfall,
      /** Shu oy qolgan tekin qismlar — Cleanet to'laydi, Eskiz'da turishi kerak. */
      freeLeftParts: health.freeLeftParts,
      freeLeftCost: health.freeLeftCost,
      unconfirmedTopups: stuck[0]?.n ?? 0,
      /** Narxi aniqlanmay qolgan xabarnomalar va ulardagi ushlangan pul. */
      unsettledPromos: {
        count: unsettled[0]?.n ?? 0,
        held: money(unsettled[0]?.held),
      },
      month: {
        spent: sum((c) => c.month.spent),
        serviceSpent: sum((c) => c.month.serviceSpent),
        promoSpent: sum((c) => c.month.promoSpent + c.month.promoHeld),
        toppedUp: sum((c) => c.month.toppedUp),
        topups: rows
          .filter((r) => !platformIds.has(r.id))
          .reduce((s, r) => s + Number(r.topups_month), 0),
        parts: sum((c) => c.month.parts),
        /** Cleanet hisobidan ketgan qismlar (tarif tekini + kod) va taxminiy narxi. */
        freeParts,
        freeCostApprox: Math.round(freeParts * (cfg.servicePartPrice ?? 0)),
        /** Ustamadan kelgan daromad; tekin SMS (Cleanet to'laydi) bu yerda ayrilmagan. */
        revenue: sum((c) => c.month.revenue),
        revenueApprox: companies.some((c) => c.month.revenueApprox),
      },
      companies,
    };
  }

  /**
   * Bitta korxona nima jo'natdi — so'nggi buyurtma SMS'lari (turi, raqam oxiri,
   * holat, kim to'ladi, narx) va xabarnomalar (matn, natija, narx). SMS matni
   * saqlanmaydi (faqat turi) — mijoz ma'lumoti qisqa bo'lsin; xabarnoma matni
   * esa korxonaning ommaviy e'loni.
   */
  async companyMessages(companyId: string, limit = 50) {
    const [company] = await this.db.query<{ id: string; name: string }[]>(
      `SELECT id, name FROM companies WHERE id = $1`,
      [companyId],
    );
    if (!company) throw new NotFoundException('Korxona topilmadi');
    const take = Math.min(Math.max(limit, 1), 200);
    const [service, promo] = await Promise.all([
      this.db.query<
        {
          id: string;
          created_at: Date;
          kind: string;
          phone_tail: string;
          status: string;
          segments: number;
          billed: string | null;
          cost: string | null;
          error: string | null;
        }[]
      >(
        `SELECT id, created_at, kind, phone_tail, status, segments, billed, cost, error
           FROM sms_messages WHERE company_id = $1
          ORDER BY created_at DESC LIMIT $2`,
        [companyId, take],
      ),
      this.db.query<
        {
          id: string;
          started_at: Date | null;
          send_at: Date | null;
          text: string | null;
          status: string;
          total: number;
          sent: number;
          delivered: number;
          cost: string | null;
          reserved: string;
        }[]
      >(
        // «ketdi / yetdi» — `PromoSmsSenderService.progressMany` bilan bir ta'rif.
        `SELECT c.id, c.started_at, c.send_at, COALESCE(c.full_text, c.text) AS text, c.status, c.total,
                c.cost, c.reserved,
                COALESCE(d.sent, 0)::int AS sent, COALESCE(d.delivered, 0)::int AS delivered
           FROM promo_sms_campaigns c
           LEFT JOIN LATERAL (
             SELECT COUNT(*) FILTER (WHERE status IN ('submitted','delivered','failed','unknown')) AS sent,
                    COUNT(*) FILTER (WHERE status = 'delivered') AS delivered
               FROM promo_sms_deliveries WHERE campaign_id = c.id) d ON true
          WHERE c.company_id = $1
          ORDER BY COALESCE(c.started_at, c.send_at, c.created_at) DESC LIMIT 20`,
        [companyId],
      ),
    ]);
    return {
      company,
      service: service.map((s) => ({
        id: s.id,
        at: s.created_at,
        kind: s.kind,
        phoneTail: s.phone_tail,
        status: s.status,
        parts: s.segments,
        billed: s.billed,
        cost: s.cost == null ? null : money(s.cost),
        error: s.error,
      })),
      promo: promo.map((p) => ({
        id: p.id,
        at: p.started_at ?? p.send_at,
        text: p.text,
        status: p.status,
        total: p.total,
        sent: p.sent,
        delivered: p.delivered,
        cost: p.cost == null ? null : money(p.cost),
        held: p.cost == null ? money(p.reserved) : 0,
      })),
    };
  }
}
