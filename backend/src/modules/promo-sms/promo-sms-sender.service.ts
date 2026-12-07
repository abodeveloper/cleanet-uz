import { CompanyAccessService } from '../../common/services/company-access.service';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  PROMO_ESKIZ_LOW_EVENT,
  PROMO_STOPPED_EVENT,
  type PromoEskizLowEvent,
  type PromoStoppedEvent,
} from '../../common/events/sms-funds.event';
import { Cron } from '@nestjs/schedule';
import { createHash } from 'crypto';
import { DataSource } from 'typeorm';
import { getJwtSecret } from '../../config/jwt.config';
import { lapsedForStage } from '../ai-assistant/health/customer-health-rules';
import { loadCustomerHistories } from '../ai-assistant/health/customer-history.query';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { SmsBalanceService } from '../sms-balance/sms-balance.service';
import {
  estimatePromoCost,
  withMarkup,
} from '../sms-balance/sms-balance-rules';
import { smsSenderName, smsSegments } from '../sms/customer-sms';
import { CustomerSmsService } from '../sms/customer-sms.service';
import {
  EskizSendRejectedError,
  EskizSmsService,
} from '../sms/eskiz-sms.service';
import {
  promoAudienceSql,
  sanitizePromoAudience,
  type PromoAudience,
} from './promo-sms-audience';
import {
  composePromoSms,
  deliveryStatusOf,
  parseDispatchMessages,
  isPromoSmsQuietHour,
  parseDispatchSpent,
  promoSmsRecipientSql,
  PROMO_SMS_BATCH,
  PROMO_SMS_MONTHLY_MAX,
  PROMO_SMS_POLL_HOURS,
  PROMO_SMS_POLL_MAX_PAGES,
  PROMO_SMS_SETTLE_AFTER_HOURS,
  PROMO_SMS_STALE_HOURS,
  PROMO_SMS_WINDOW_DAYS,
  eskizCoversPromo,
  promoRecipientGroup,
  promoRecipientGroupSql,
  promoRecipientReason,
  type PromoRecipientGroup,
} from './promo-sms-rules';

/** TypeORM Postgres'da `UPDATE … RETURNING` — `[qatorlar, soni]`. */
function rowsOf<T>(raw: unknown): T[] {
  return (Array.isArray(raw) && Array.isArray(raw[0]) ? raw[0] : raw) as T[];
}

type CampaignRow = {
  id: string;
  company_id: string;
  audience: PromoAudience;
  text: string | null;
  full: string | null;
  dispatch_id: number | null;
  template_id: string | null;
};

const EMPTY_PROGRESS = {
  pending: 0,
  sent: 0,
  delivered: 0,
  failed: 0,
  skipped: 0,
  unknown: 0,
  rejected: 0,
  expired: 0,
};

/**
 * `sending` bo'lib, oluvchilar surati olinmagan (`dispatch_id` yo'q) tarqatma
 * shuncha vaqtdan keyin «qotib qolgan» hisoblanadi: tayyorlash soniyalar
 * oladi, bundan uzog'i — jarayon tayyorlash o'rtasida to'xtagan (qayta ishga
 * tushish, o'chish).
 */
const STUCK_START_MINUTES = 10;

/**
 * SMS xabarnomani YUBORISH. Pul: boshlashda taxmin band qilinadi (ref =
 * xabarnoma id — bir marta), 48 soatdan keyin Eskiz'ning haqiqiy xarajati +
 * ustama bilan yakunlanadi, hech narsa ketmasa qaytadi. Ketgan SMS qaytarib
 * bo'lmaydi: Eskiz javob bermasa qatorlar «noma'lum» bo'ladi va HECH QACHON
 * qayta yuborilmaydi.
 *
 * Faqat production'da (yoki `PROMO_SMS_DEV=1`) — lokal bazada haqiqiy Eskiz
 * kalitlari bor, sinov xabarnomasi haqiqiy mijozlarga ketardi.
 */
/**
 * Ro'yxatdagi qidiruv (ism yoki telefon raqamlari) — $2 matn, $3 raqamlar.
 * Bo'sh qidiruv hammasini qaytaradi. Rahbar ko'p rozilar orasidan bitta
 * odamni topib chiqarib tashlashi uchun (2026-12-06).
 */
const SEARCH_SQL = `($2 = '' OR c.full_name ILIKE '%' || $2 || '%'
  OR ($3 <> '' AND regexp_replace(c.phone_number, '\\D', '', 'g') LIKE '%' || $3 || '%'))`;

function searchParams(q: string): [string, string] {
  const text = q
    .trim()
    .slice(0, 60)
    .replace(/[%_\\]/g, '');
  const digits = text.replace(/\D/g, '');
  return [text, digits.length >= 3 ? digits : ''];
}

@Injectable()
export class PromoSmsSenderService {
  private readonly logger = new Logger(PromoSmsSenderService.name);
  private running = false;
  private settling = false;
  private settleAgain = false;

  constructor(
    private readonly db: DataSource,
    private readonly eskiz: EskizSmsService,
    private readonly customerSms: CustomerSmsService,
    private readonly balance: SmsBalanceService,
    private readonly platform: PlatformSettingsService,
    private readonly config: ConfigService,
    private readonly access: CompanyAccessService,
    // Ixtiyoriy: int-testlar servisni qo'lda yig'adi (hodisasiz).
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  private enabled(): boolean {
    return (
      process.env.NODE_ENV === 'production' || process.env.PROMO_SMS_DEV === '1'
    );
  }

  /** Callback manzili uchun maxfiy kalit (Eskiz callback'i imzolanmaydi). */
  callbackToken(): string {
    return createHash('sha256')
      .update(`${getJwtSecret(this.config)}:eskiz-callback`)
      .digest('hex')
      .slice(0, 32);
  }

  // ── Kimga ──────────────────────────────────────────────────────────

  /**
   * Oluvchi sharti: rozi, tanlovda, 30 kunda chegaradan oshmagan.
   *
   * Xizmat SMS'ining «Telegram'i borlarga SMS yubormaslik» sozlamasi
   * (`customerSmsAlsoTelegram`) bu yerda QO'LLANMAYDI: xabarnoma Telegram'ga
   * ketmaydi, demak u «tejash» emas — mijozni xabarnomadan butunlay chiqarardi.
   * Botda rozi bo'lgan har kimning Telegram'i bor, ular hech qachon olmasdi.
   * Rad etilgan variant: botda rozi bo'lganlarga xabarnomani bot orqali yuborish —
   * xabarnoma pullik SMS, e'lon (bot) alohida yo'l.
   */
  async recipientsWhere(
    companyId: string,
    audience: PromoAudience,
  ): Promise<string> {
    return `${await this.audienceWhere(companyId, audience)} AND ${this.capSql(await this.monthlyMax(companyId))}`;
  }

  /**
   * Bir mijozga 30 kunda nechta xabarnoma SMS'i: korxonaniki, bo'lmasa
   * platformaniki (super admin, 2026-12-06; standart `PROMO_SMS_MONTHLY_MAX`).
   */
  async monthlyMax(companyId: string): Promise<number> {
    const [row] = (await this.db.query(
      `SELECT sms_promo_monthly_max AS own FROM companies WHERE id = $1`,
      [companyId],
    )) as { own: number | null }[];
    if (row?.own != null) return Math.min(30, Math.max(1, row.own));
    // Int-testlarda platforma xizmati soxta bo'lishi mumkin.
    return typeof this.platform?.getPromoMonthlyMax === 'function'
      ? this.platform.getPromoMonthlyMax()
      : PROMO_SMS_MONTHLY_MAX;
  }

  /** Rozi va tanlovda — 30 kunlik chegarasiz (formadagi «N tasi chegarada» uchun). */
  private async audienceWhere(
    companyId: string,
    audience: PromoAudience,
  ): Promise<string> {
    const a = sanitizePromoAudience(audience);
    const lapsedIds =
      a.kind === 'lapsed'
        ? lapsedForStage(
            await loadCustomerHistories(this.db, companyId),
            new Date(),
          ).map((c) => c.id)
        : [];
    return `${promoSmsRecipientSql('c')} AND ${promoAudienceSql(a, 'c', lapsedIds)}`;
  }

  /**
   * 30 kunlik chegara. Boshqa ketayotgan tarqatmalarning hali yuborilmagan
   * (`pending`) qatorlarini ham sanaydi — bir vaqtda boshlangan ikki
   * tarqatma bitta odamga chegaradan ortiq yubormasin.
   */
  private capSql(max: number): string {
    return `(SELECT COUNT(*) FROM promo_sms_deliveries d
            WHERE d.customer_id = c.id
              AND (d.status = 'pending'
                   OR (d.status IN ('submitted','delivered','unknown')
                       AND d.submitted_at > now() - interval '${PROMO_SMS_WINDOW_DAYS} days'))) < ${Math.max(1, Math.floor(max))}`;
  }

  /**
   * Tanlovda nechta oluvchi va nechta rozi 30 kunlik chegaraga yetgani
   * (ular jo'natmaga qo'shilmaydi). Forma «4 rozidan 3 tasiga — 1 tasi
   * chegarada» deydi: rahbar «bitta mijoz qayoqqa ketdi?» demasin (2026-12-06).
   */
  async audienceSummary(
    companyId: string,
    audience: PromoAudience,
  ): Promise<{ recipients: number; capped: number }> {
    const base = await this.audienceWhere(companyId, audience);
    const max = await this.monthlyMax(companyId);
    const [row] = (await this.db.query(
      `SELECT COUNT(*) FILTER (WHERE ${this.capSql(max)}) AS n, COUNT(*) AS total
         FROM customers c WHERE c.company_id = $1 AND ${base}`,
      [companyId],
    )) as { n: string; total: string }[];
    const recipients = Number(row?.n ?? 0);
    return { recipients, capped: Number(row?.total ?? 0) - recipients };
  }

  async countRecipients(
    companyId: string,
    audience: PromoAudience,
    q = '',
  ): Promise<number> {
    const where = await this.recipientsWhere(companyId, audience);
    const [row] = (await this.db.query(
      `SELECT COUNT(*) AS n FROM customers c WHERE c.company_id = $1 AND ${where} AND ${SEARCH_SQL}`,
      [companyId, ...searchParams(q)],
    )) as { n: string }[];
    return Number(row?.n ?? 0);
  }

  /**
   * Tanlovdagi odamlar — `countRecipients` bilan AYNAN bir shart, shuning
   * uchun «N kishiga boradi» va ro'yxat hech qachon farq qilmaydi. Rahbar
   * «shu bir kishi kim?» deb so'rardi (2026-12-01).
   */
  /**
   * Tanlovdagi, lekin 30 kunlik chegaraga yetgan rozilar — kim va qachondan
   * yana olishi mumkin (owner 2026-12-06: «chegaradagilar qaysilar?»).
   * `nextAt` — oynadagi qatorlardan `monthlyMax`-chi eng eskisi
   * chiqib ketadigan kun; navbatdagi (`pending`) qator «hozir» deb sanaladi.
   */
  async listCapped(
    companyId: string,
    audience: PromoAudience,
    limit: number,
    q = '',
  ): Promise<
    { id: string; name: string; phone: string; nextAt: string | null }[]
  > {
    const base = await this.audienceWhere(companyId, audience);
    const max = await this.monthlyMax(companyId);
    const rows = await this.db.query<
      {
        id: string;
        full_name: string;
        phone_number: string;
        next_at: Date | null;
      }[]
    >(
      `SELECT c.id, c.full_name, c.phone_number,
              (SELECT (array_agg(COALESCE(d.submitted_at, now())
                                 ORDER BY COALESCE(d.submitted_at, now())))
                        [GREATEST(1, COUNT(*)::int - ${max} + 1)]
                      + interval '${PROMO_SMS_WINDOW_DAYS} days'
                 FROM promo_sms_deliveries d
                WHERE d.customer_id = c.id
                  AND (d.status = 'pending'
                       OR (d.status IN ('submitted','delivered','unknown')
                           AND d.submitted_at > now() - interval '${PROMO_SMS_WINDOW_DAYS} days'))) AS next_at
         FROM customers c
        WHERE c.company_id = $1 AND ${base} AND NOT ${this.capSql(max)} AND ${SEARCH_SQL}
        ORDER BY next_at NULLS LAST, c.full_name
        LIMIT $4`,
      [companyId, ...searchParams(q), limit],
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.full_name,
      phone: r.phone_number,
      nextAt: r.next_at ? new Date(r.next_at).toISOString() : null,
    }));
  }

  async listRecipients(
    companyId: string,
    audience: PromoAudience,
    limit: number,
    q = '',
  ): Promise<
    {
      id: string;
      name: string;
      phone: string;
      consentAt: string | null;
      consentSource: string | null;
    }[]
  > {
    const where = await this.recipientsWhere(companyId, audience);
    const rows = await this.db.query<
      {
        id: string;
        full_name: string;
        phone_number: string;
        promo_sms_consent_at: Date | null;
        promo_sms_consent_source: string | null;
      }[]
    >(
      `SELECT c.id, c.full_name, c.phone_number, c.promo_sms_consent_at,
              c.promo_sms_consent_source
         FROM customers c
        WHERE c.company_id = $1 AND ${where} AND ${SEARCH_SQL}
        ORDER BY c.promo_sms_consent_at DESC NULLS LAST, c.full_name
        LIMIT $4`,
      [companyId, ...searchParams(q), limit],
    );
    return rows.map((r) => ({
      id: r.id,
      name: r.full_name,
      phone: r.phone_number,
      consentAt: r.promo_sms_consent_at
        ? new Date(r.promo_sms_consent_at).toISOString()
        : null,
      consentSource: r.promo_sms_consent_source,
    }));
  }

  /**
   * Jo'natmaning oluvchilari: kim, telefon, guruh va sabab. Qidiruv ism yoki
   * telefon bo'yicha (`SEARCH_SQL`); guruh sonlari qidiruvsiz — tab sonlari
   * jo'natmaning o'zi haqida.
   */
  async campaignRecipients(
    companyId: string,
    campaignId: string,
    group: PromoRecipientGroup | null,
    q: string,
    limit: number,
    offset = 0,
  ) {
    const [counts] = (await this.db.query(
      `SELECT COUNT(*) AS "all",
              COUNT(*) FILTER (WHERE ${promoRecipientGroupSql('delivered', 'd')}) AS delivered,
              COUNT(*) FILTER (WHERE ${promoRecipientGroupSql('failed', 'd')}) AS failed,
              COUNT(*) FILTER (WHERE ${promoRecipientGroupSql('waiting', 'd')}) AS waiting,
              COUNT(*) FILTER (WHERE ${promoRecipientGroupSql('notSent', 'd')}) AS "notSent"
         FROM promo_sms_deliveries d
        WHERE d.campaign_id = $1 AND d.company_id = $2`,
      [campaignId, companyId],
    )) as Record<string, string>[];
    const rows = (await this.db.query(
      `SELECT d.id, d.customer_id, d.status, d.eskiz_status, d.error,
              COALESCE(d.submitted_at, d.updated_at) AS at,
              c.full_name, c.phone_number,
              COUNT(*) OVER() AS matched
         FROM promo_sms_deliveries d
         JOIN customers c ON c.id = d.customer_id
        WHERE d.campaign_id = $4 AND d.company_id = $1
          AND ${SEARCH_SQL}
          ${group ? `AND ${promoRecipientGroupSql(group, 'd')}` : ''}
        ORDER BY c.full_name, d.id
        LIMIT $5 OFFSET $6`,
      [companyId, ...searchParams(q), campaignId, limit, offset],
    )) as {
      id: string;
      customer_id: string;
      status: string;
      eskiz_status: string | null;
      error: string | null;
      at: Date | null;
      full_name: string;
      phone_number: string;
      matched: string;
    }[];
    const num = (k: string) => Number(counts?.[k] ?? 0);
    return {
      // Tanlangan tab + qidiruvga mos jami — «Yana ko'rsatish» shundan biladi.
      // Sahifa bo'sh bo'lsa (offset oxiridan o'tgan) — bu sahifaga 0.
      matched: Number(rows[0]?.matched ?? 0),
      counts: {
        all: num('all'),
        delivered: num('delivered'),
        failed: num('failed'),
        waiting: num('waiting'),
        notSent: num('notSent'),
      },
      people: rows.map((r) => ({
        id: r.id,
        customerId: r.customer_id,
        name: r.full_name,
        phone: r.phone_number,
        group: promoRecipientGroup(r.status),
        reason: promoRecipientReason(r.status, r.eskiz_status, r.error),
        at: r.at ? new Date(r.at).toISOString() : null,
      })),
    };
  }

  // ── Rahbar amallari ────────────────────────────────────────────────

  async cancel(companyId: string, id: string) {
    await this.db.query(
      `UPDATE promo_sms_campaigns SET status = 'cancelled', error = 'by_owner'
        WHERE id = $1 AND company_id = $2 AND status = 'scheduled'`,
      [id, companyId],
    );
  }

  /** Yuborish holati — forma va natija uchun. */
  async progress(id: string) {
    return (await this.progressMany([id])).get(id) ?? { ...EMPTY_PROGRESS };
  }

  async progressMany(ids: string[]) {
    const out = new Map<string, typeof EMPTY_PROGRESS>();
    if (!ids.length) return out;
    const rows = (await this.db.query(
      `SELECT campaign_id,
              COUNT(*) FILTER (WHERE status = 'pending') AS pending,
              COUNT(*) FILTER (WHERE status IN ('submitted','delivered','failed','unknown')) AS sent,
              COUNT(*) FILTER (WHERE status = 'delivered') AS delivered,
              COUNT(*) FILTER (WHERE status = 'failed') AS failed,
              COUNT(*) FILTER (WHERE status = 'skipped') AS skipped,
              COUNT(*) FILTER (WHERE status = 'unknown') AS unknown,
              COUNT(*) FILTER (WHERE status = 'rejected') AS rejected,
              COUNT(*) FILTER (WHERE status = 'expired') AS expired
         FROM promo_sms_deliveries WHERE campaign_id = ANY($1) GROUP BY campaign_id`,
      [ids],
    )) as Record<string, string>[];
    for (const r of rows) {
      out.set(r.campaign_id, {
        pending: Number(r.pending),
        sent: Number(r.sent),
        delivered: Number(r.delivered),
        failed: Number(r.failed),
        skipped: Number(r.skipped),
        unknown: Number(r.unknown),
        rejected: Number(r.rejected),
        expired: Number(r.expired),
      });
    }
    return out;
  }

  // ── Navbat ─────────────────────────────────────────────────────────

  @Cron('*/30 * * * * *')
  async tick(): Promise<void> {
    if (!this.enabled() || this.running) return;
    this.running = true;
    try {
      await this.recoverStuck();
      // 18:00–09:00 (qonun) boshlanmaydi ham, partiya ham ketmaydi: yarim
      // qolgan jo'natma ertasi 09:00 da davom etadi (`expireIfStale` bunga
      // tegmaydi — u faqat SMS o'chiq bo'lganda chaqiriladi).
      if (!isPromoSmsQuietHour(new Date())) {
        await this.startDue();
        await this.sendBatches();
      }
    } catch (err) {
      this.logger.warn(`SMS xabarnoma navbati: ${String(err)}`);
    } finally {
      this.running = false;
    }
  }

  // Asosiy yo'l — oxirgi hisobot kelgan zahoti (`applyCallback`,
  // `pollStatuses`); bu — zaxira.
  @Cron('*/5 * * * *')
  async settleTick(): Promise<void> {
    if (!this.enabled()) return;
    try {
      await this.settleDue();
    } catch (err) {
      this.logger.warn(`SMS xabarnoma yakuni: ${String(err)}`);
    }
  }

  /**
   * Yetkazish holati callback'siz: Eskiz'dan jo'natma bo'yicha so'raladi
   * (10 daqiqada bir, yakuniy hisobgacha). Callback kelmasa (manzil yo'q,
   * Eskiz yubormadi) ham «Yetdi» soni to'ladi; «noma'lum» qatorlar Eskiz
   * ro'yxatida bo'lsa «ketdi» bo'ladi.
   */
  @Cron('3-59/10 * * * *')
  async pollTick(): Promise<void> {
    if (!this.enabled()) return;
    try {
      await this.pollStatuses();
    } catch (err) {
      this.logger.warn(`SMS jo'natma holati: ${String(err)}`);
    }
  }

  async pollStatuses(): Promise<void> {
    const rows = (await this.db.query(
      `SELECT c.id, c.dispatch_id FROM promo_sms_campaigns c
        WHERE c.status IN ('sending','sent') AND c.dispatch_id IS NOT NULL
          AND c.started_at > now() - interval '${PROMO_SMS_POLL_HOURS} hours'
          AND EXISTS (SELECT 1 FROM promo_sms_deliveries d
                       WHERE d.campaign_id = c.id AND d.status IN ('submitted','unknown'))
        ORDER BY c.started_at LIMIT 5`,
    )) as { id: string; dispatch_id: number }[];
    for (const c of rows) {
      for (let page = 1; page <= PROMO_SMS_POLL_MAX_PAGES; page++) {
        const raw = await this.eskiz.messagesByDispatch(c.dispatch_id, page);
        if (raw == null) break;
        const { rows: msgs, hasMore } = parseDispatchMessages(raw);
        for (const m of msgs) await this.applyStatus(m.userSmsId, m.status);
        if (!hasMore || !msgs.length) break;
      }
    }
    if (rows.length) await this.settleDue();
  }

  /** Vaqti kelganini boshlash: tekshiruv → pul band → oluvchilar surati. */
  async startDue(): Promise<void> {
    const due = rowsOf<CampaignRow>(
      await this.db.query(
        `UPDATE promo_sms_campaigns c SET status = 'sending', started_at = now()
          WHERE c.id IN (
            SELECT id FROM promo_sms_campaigns
             WHERE status = 'scheduled' AND send_at <= now()
             -- Eng avval rejalashtirilgani birinchi: tartibsiz olsa, ko'p
             -- tarqatma bo'lganda eskisi navbatda cheksiz kutib qolishi mumkin.
             ORDER BY send_at
             LIMIT 3 FOR UPDATE SKIP LOCKED)
        RETURNING c.id, c.company_id, c.audience, c.text, c.full_text AS full, c.template_id`,
      ),
    );
    for (const c of due) {
      let problem: string | null;
      try {
        problem = await this.prepare(c);
      } catch (err) {
        // Bittasining xatosi qolganlarini `sending`da qoldirmasin.
        this.logger.warn(
          `SMS xabarnoma tayyorlanmadi: ${c.id} — ${String(err)}`,
        );
        await this.abortStart(c.id, c.company_id);
        continue;
      }
      if (problem) {
        await this.db.query(
          `UPDATE promo_sms_campaigns SET status = 'cancelled', error = $2, finished_at = now() WHERE id = $1`,
          [c.id, problem],
        );
        this.logger.warn(`SMS xabarnoma boshlanmadi: ${c.id} — ${problem}`);
        this.stopped(c.id, c.company_id, problem);
      }
    }
  }

  /**
   * Tayyorlash bitmay qolgan tarqatma. Pul hali band qilinmagan bo'lsa (Eskiz
   * balansini so'rashda tarmoq xatosi va h.k.) — rejaga qaytadi, keyingi
   * navbatda yana urinadi. Band qilingan bo'lsa — qaytariladi va tarqatma
   * `send_failed` bilan to'xtaydi: band qilish yozuvi xabarnoma id'si bilan
   * BIR MARTA (`UQ_sms_balance_entries_kind_ref`), qayta band qilib bo'lmaydi.
   */
  private async abortStart(id: string, companyId: string): Promise<void> {
    const [held] = (await this.db.query(
      `SELECT 1 FROM sms_balance_entries WHERE kind = 'reserve' AND ref = $1 LIMIT 1`,
      [id],
    )) as unknown[];
    if (!held) {
      await this.db.query(
        `UPDATE promo_sms_campaigns SET status = 'scheduled', started_at = NULL
          WHERE id = $1 AND status = 'sending' AND dispatch_id IS NULL`,
        [id],
      );
      return;
    }
    await this.balance.release(companyId, id);
    const res = (await this.db.query(
      `UPDATE promo_sms_campaigns SET status = 'cancelled', error = 'send_failed', finished_at = now()
        WHERE id = $1 AND status = 'sending' AND dispatch_id IS NULL`,
      [id],
    )) as [unknown[], number];
    if (res[1]) this.stopped(id, companyId, 'send_failed');
  }

  private stopped(campaignId: string, companyId: string, reason: string) {
    const e: PromoStoppedEvent = { campaignId, companyId, reason };
    this.events?.emit(PROMO_STOPPED_EVENT, e);
  }

  /** Boshqa ketayotgan tarqatmalarning hali Eskiz'ga ketmagan qismlari (barcha korxonalar). */
  private async inflightParts(exceptId: string | null): Promise<number> {
    const [row] = (await this.db.query(
      `SELECT COALESCE(SUM(d.parts), 0) AS n
         FROM promo_sms_deliveries d
         JOIN promo_sms_campaigns c ON c.id = d.campaign_id
        WHERE c.status = 'sending' AND d.status = 'pending'
          AND ($1::uuid IS NULL OR c.id <> $1::uuid)`,
      [exceptId],
    )) as { n: string }[];
    return Number(row?.n ?? 0);
  }

  /**
   * Cleanet'ning Eskiz hisobi shu xabarnomani qoplaydimi (`eskizCoversPromo`).
   * Qoplamasa super adminga darhol xabar (`PROMO_ESKIZ_LOW_EVENT`; `alertKey`
   * — bir holatga bitta xabar). Eskiz hisobi BARCHA korxonalarga bitta:
   * boshqa ketayotgan xabarnomalarning hali yuborilmagan qismlari ham shu
   * balansdan yechiladi — `get-limit` ularni hali ko'rmaydi.
   */
  async eskizCheck(input: {
    companyId: string;
    parts: number;
    exceptId: string | null;
    alertKey: string;
  }): Promise<boolean> {
    const cfg = await this.balance.configFor(input.companyId);
    const eskizCost = input.parts * cfg.partPrice;
    const [eskizBalance, inflightParts] = await Promise.all([
      this.eskiz.getLimit(),
      this.inflightParts(input.exceptId),
    ]);
    const ok = eskizCoversPromo({
      eskiz: eskizBalance,
      inflightCost: inflightParts * cfg.partPrice,
      cost: eskizCost,
      reserve: cfg.serviceReserve,
    });
    if (!ok) {
      // Rahbar faqat «vaqtinchalik cheklov»ni ko'radi — to'ldirish Cleanet
      // ishi, super admin kunlik xabarni kutmasin.
      const e: PromoEskizLowEvent = {
        campaignId: input.alertKey,
        companyId: input.companyId,
        eskizCost,
        eskizBalance,
      };
      this.events?.emit(PROMO_ESKIZ_LOW_EVENT, e);
    }
    return ok;
  }

  /** Tayyorlash o'rtasida jarayon to'xtagan tarqatmalar (`STUCK_START_MINUTES`). */
  async recoverStuck(): Promise<void> {
    const rows = (await this.db.query(
      `SELECT id, company_id FROM promo_sms_campaigns
        WHERE status = 'sending' AND dispatch_id IS NULL
          AND started_at < now() - interval '${STUCK_START_MINUTES} minutes'
        LIMIT 10`,
    )) as { id: string; company_id: string }[];
    for (const r of rows) {
      this.logger.warn(`SMS xabarnoma tayyorlashda qotib qolgan: ${r.id}`);
      await this.abortStart(r.id, r.company_id);
    }
  }

  /** `null` — boshlandi; aks holda sabab kodi. */
  private async prepare(c: CampaignRow): Promise<string | null> {
    if (!c.full) return 'not_approved';
    if (!(await this.textStillValid(c))) return 'text_changed';
    if (!(await this.templateStillApproved(c))) return 'not_approved';
    if (await this.customerSms.promoOff(c.company_id)) return 'sms_off';
    // Promo — yangi ish: obuna to'liq bo'lmasa boshlanmaydi. Kutib turmaydi:
    // to'xtatilgan korxona rahbari bekor qila olmaydi (yozuv yopiq), to'lagach
    // eskirgan aksiya kutilmaganda ketib qolardi.
    if (!(await this.access.customerChannels(c.company_id)).newWork) {
      return 'subscription';
    }

    const where = await this.recipientsWhere(c.company_id, c.audience);
    const [cnt] = (await this.db.query(
      `SELECT COUNT(*) AS n FROM customers c WHERE c.company_id = $1 AND ${where}`,
      [c.company_id],
    )) as { n: string }[];
    const total = Number(cnt?.n ?? 0);
    if (total === 0) return 'no_recipients';

    // Ustama korxona rejimidan (tannarx rejimida 0).
    const cfg = await this.balance.configFor(c.company_id);
    const parts = smsSegments(c.full);
    // Rejalashtirilgani yaratilgandan keyin ham: boshlash paytida qayta.
    if (
      !(await this.eskizCheck({
        companyId: c.company_id,
        parts: parts * total,
        exceptId: c.id,
        alertKey: c.id,
      }))
    )
      return 'eskiz_low';

    const estimate = estimatePromoCost({
      parts: parts * total,
      eskizPartPrice: cfg.partPrice,
      markupPct: cfg.markupPct,
    });
    // Xizmat SMS'i balansdan to'lanadigan korxonada xabarnoma ularning
    // zaxirasini yemaydi (`promoKeep`) — forma ham shu summani ko'rsatadi.
    if (
      !(await this.balance.reserve(
        c.company_id,
        c.id,
        estimate,
        'SMS xabarnoma',
        await this.customerSms.promoKeep(c.company_id),
      ))
    )
      return 'balance';

    try {
      await this.db.transaction(async (m) => {
        await m.query(
          `INSERT INTO promo_sms_deliveries (campaign_id, company_id, customer_id, parts)
           SELECT $1, c.company_id, c.id, $3 FROM customers c
            WHERE c.company_id = $2 AND ${where}
           ON CONFLICT (campaign_id, customer_id) DO NOTHING`,
          [c.id, c.company_id, parts],
        );
        const [seq] = (await m.query(
          `SELECT nextval('promo_sms_dispatch_seq') AS v`,
        )) as { v: string }[];
        await m.query(
          `UPDATE promo_sms_campaigns SET dispatch_id = $2, total =
             (SELECT COUNT(*) FROM promo_sms_deliveries WHERE campaign_id = $1),
             reserved = $3
           WHERE id = $1`,
          [c.id, Number(seq.v), estimate],
        );
      });
    } catch (err) {
      await this.balance.release(c.company_id, c.id);
      throw err;
    }
    return null;
  }

  async sendBatches(): Promise<void> {
    const rows = (await this.db.query(
      `SELECT id, company_id, full_text AS full, dispatch_id FROM promo_sms_campaigns
        WHERE status = 'sending' AND dispatch_id IS NOT NULL
        ORDER BY started_at LIMIT 3`,
    )) as Pick<CampaignRow, 'id' | 'company_id' | 'full' | 'dispatch_id'>[];
    for (const c of rows) await this.sendBatch(c);
  }

  private async sendBatch(
    c: Pick<CampaignRow, 'id' | 'company_id' | 'full' | 'dispatch_id'>,
  ) {
    // Navbatda turganida rozilik olinib qolgan bo'lishi mumkin — o'tkazib yuboriladi.
    await this.db.query(
      `UPDATE promo_sms_deliveries d SET status = 'skipped', error = 'no_consent'
         FROM customers c
        WHERE d.campaign_id = $1 AND d.status = 'pending' AND c.id = d.customer_id
          AND NOT ${promoSmsRecipientSql('c')}`,
      [c.id],
    );
    // Avval «ketdi» deb belgilanadi, keyin so'rov: javobsiz qolsa qayta yuborilmaydi.
    const batch = rowsOf<{ id: string; customer_id: string; ref: string }>(
      await this.db.query(
        `UPDATE promo_sms_deliveries d SET status = 'submitted', submitted_at = now()
          WHERE d.id IN (
            SELECT id FROM promo_sms_deliveries
             WHERE campaign_id = $1 AND status = 'pending'
             ORDER BY created_at LIMIT ${PROMO_SMS_BATCH}
             FOR UPDATE SKIP LOCKED)
        RETURNING d.id, d.customer_id, d.ref`,
        [c.id],
      ),
    );
    if (!batch.length) {
      await this.db.query(
        `UPDATE promo_sms_campaigns SET status = 'sent', finished_at = now()
          WHERE id = $1 AND status = 'sending'
            AND NOT EXISTS (SELECT 1 FROM promo_sms_deliveries WHERE campaign_id = $1 AND status = 'pending')`,
        [c.id],
      );
      return;
    }
    const phones = (await this.db.query(
      `SELECT id, phone_number FROM customers WHERE id = ANY($1)`,
      [batch.map((b) => b.customer_id)],
    )) as { id: string; phone_number: string }[];
    const phoneOf = new Map(phones.map((p) => [p.id, p.phone_number]));
    const base = await this.platform.getPublicApiBaseUrl();
    const callbackUrl = base
      ? `${base.replace(/\/+$/, '')}/sms/eskiz-callback/${this.callbackToken()}`
      : null;
    try {
      const res = await this.eskiz.sendBatch({
        messages: batch.map((b) => ({
          // Eskiz `user_sms_id` — ko'pi bilan 12 belgi; uuid sig'maydi.
          userSmsId: String(b.ref),
          to: phoneOf.get(b.customer_id) ?? '',
          text: c.full!,
        })),
        dispatchId: c.dispatch_id!,
        callbackUrl,
      });
      if (!res) {
        // SMS o'chirilgan / sozlanmagan — hech narsa ketmadi, navbatga qaytadi.
        await this.db.query(
          `UPDATE promo_sms_deliveries SET status = 'pending', submitted_at = NULL WHERE id = ANY($1)`,
          [batch.map((b) => b.id)],
        );
        await this.expireIfStale(c.id);
      }
    } catch (err) {
      if (err instanceof EskizSendRejectedError) {
        // Eskiz aniq rad etdi — SMS ketmagan. 429 — keyinroq qayta; qolgani
        // «rad etildi» (yuborilganlar soniga ham, yakuniy hisobga ham kirmaydi).
        await this.db.query(
          err.retry
            ? `UPDATE promo_sms_deliveries SET status = 'pending', submitted_at = NULL WHERE id = ANY($1)`
            : `UPDATE promo_sms_deliveries SET status = 'rejected', submitted_at = NULL, error = $2 WHERE id = ANY($1)`,
          err.retry
            ? [batch.map((b) => b.id)]
            : [batch.map((b) => b.id), err.message.slice(0, 200)],
        );
        this.logger.error(
          `SMS xabarnoma partiyasini Eskiz rad etdi (${err.httpStatus}): ${c.id} — ${err.message}`,
        );
        return;
      }
      await this.db.query(
        `UPDATE promo_sms_deliveries SET status = 'unknown', error = $2 WHERE id = ANY($1)`,
        [batch.map((b) => b.id), String(err).slice(0, 200)],
      );
      this.logger.error(
        `SMS xabarnoma partiyasi javobsiz: ${c.id} — ${String(err)}`,
      );
    }
  }

  /**
   * SMS uzoq vaqt yuborib bo'lmasa (`PROMO_SMS_STALE_HOURS`), qolganlari
   * `expired`: aksiyani kechikib yubormaymiz. Keyingi navbatda tarqatma
   * tugaydi; hech narsa ketmagan bo'lsa band qilingan pul qaytadi.
   */
  private async expireIfStale(campaignId: string): Promise<void> {
    await this.db.query(
      `UPDATE promo_sms_deliveries SET status = 'expired', error = 'sms_off'
        WHERE campaign_id = $1 AND status = 'pending'
          AND EXISTS (SELECT 1 FROM promo_sms_campaigns
                       WHERE id = $1 AND started_at < now() - interval '${PROMO_SMS_STALE_HOURS} hours')`,
      [campaignId],
    );
  }

  /**
   * Yakun: oxirgi hisobot kelgan zahoti (`submitted`/`unknown` qolmadi) yoki
   * eng kechi 48 soatdan keyin — Eskiz xarajati + ustama; hech narsa ketmagan
   * bo'lsa — qaytarish. Owner 2026-12-06: «Eskiz darrov yechyabdi, nega biz
   * kutyapmiz?» — pul ikki kun ushlanardi, hisobotlar daqiqalarda kelsa ham.
   * Eskiz ketgan HAR SMS uchun yuborishda yechadi; qaysi raqam qaysi operator
   * (narx) ekanini esa hisobotlar aytadi — shuning uchun yuborish zahoti emas.
   * Rejected: hisobotdan keyin 30 daqiqa kutish (owner: «nega 30 minut?»).
   * Bir vaqtda bittasi (`settling`); band paytida kelgan chaqiruv tugagach
   * yana bir marta yuradi (`settleAgain`), shunda oxirgi hisobot yo'qolmaydi.
   */
  async settleDue(): Promise<void> {
    if (this.settling) {
      this.settleAgain = true;
      return;
    }
    this.settling = true;
    try {
      do {
        this.settleAgain = false;
        await this.settleBatch();
      } while (this.settleAgain);
    } finally {
      this.settling = false;
    }
  }

  private async settleBatch(): Promise<void> {
    const rows = (await this.db.query(
      `SELECT c.id, c.company_id, c.dispatch_id FROM promo_sms_campaigns c
        WHERE c.status IN ('sent','cancelled') AND c.settled_at IS NULL AND c.reserved > 0
          AND (c.finished_at < now() - interval '${PROMO_SMS_SETTLE_AFTER_HOURS} hours'
               OR (c.finished_at IS NOT NULL
                   AND NOT EXISTS (SELECT 1 FROM promo_sms_deliveries d
                                    WHERE d.campaign_id = c.id
                                      AND d.status IN ('submitted','unknown'))))
        -- Eskiz javobi tanilmagani (settle_raw bor) oxirida: ular har soat
        -- qayta so'raladi va oldinda tursa yangilarining yakunini to'sardi.
        ORDER BY (c.settle_raw IS NOT NULL), c.finished_at
        LIMIT 10`,
    )) as { id: string; company_id: string; dispatch_id: number | null }[];
    for (const c of rows) {
      const [p] = (await this.db.query(
        `SELECT COUNT(*) AS n FROM promo_sms_deliveries
          WHERE campaign_id = $1 AND status IN ('submitted','delivered','failed','unknown')`,
        [c.id],
      )) as { n: string }[];
      if (Number(p?.n ?? 0) === 0 || c.dispatch_id == null) {
        await this.balance.release(c.company_id, c.id);
        await this.db.query(
          `UPDATE promo_sms_campaigns SET settled_at = now(), cost = 0 WHERE id = $1`,
          [c.id],
        );
        continue;
      }
      // Avval har SMS narxi (Eskiz ro'yxatida `price`) — bu darrov bor.
      // `total-by-dispatch` jamlanmasi Eskiz'da kechikib yangilanardi (owner
      // 2026-12-06: «Eskiz pulni yechdi, bu yer yangilanmadi») — u zaxira.
      const perSms = await this.dispatchPriceSum(
        c.dispatch_id,
        Number(p?.n ?? 0),
      );
      let spent = perSms;
      if (spent === null) {
        const raw = await this.eskiz.totalByDispatch(c.dispatch_id);
        spent = parseDispatchSpent(raw);
        await this.db.query(
          `UPDATE promo_sms_campaigns SET settle_raw = $2 WHERE id = $1`,
          [c.id, raw == null ? null : JSON.stringify(raw).slice(0, 4000)],
        );
      }
      if (spent === null) {
        // Javob tanilmadi — band qilingan pul joyida qoladi, xom javob saqlandi.
        this.logger.warn(
          `SMS xabarnoma yakuni: Eskiz javobi tanilmadi (${c.id})`,
        );
        continue;
      }
      // Ustama yakun paytidagi rejimdan: rejim yuborish va yakun orasida
      // o'zgarsa, yangisi amal qiladi (super admin qo'lda o'zgartiradi).
      const actual = withMarkup(
        spent,
        (await this.balance.configFor(c.company_id)).markupPct,
      );
      await this.balance.settle(c.company_id, c.id, actual);
      await this.db.query(
        `UPDATE promo_sms_campaigns SET settled_at = now(), cost = $2, eskiz_cost = $3 WHERE id = $1`,
        [c.id, actual, Math.round(spent)],
      );
    }
  }

  /**
   * Jo'natmadagi har SMS'ning Eskiz narxi yig'indisi (so'm, ustamasiz) yoki
   * `null` — HAMMA ketgan SMS'ning narxi hali ma'lum emas (bittasi yetmasa
   * ham yig'indi kam chiqardi, shuning uchun qisman summa olinmaydi).
   */
  private async dispatchPriceSum(
    dispatchId: number,
    sent: number,
  ): Promise<number | null> {
    const prices = new Map<string, number>();
    for (let page = 1; page <= PROMO_SMS_POLL_MAX_PAGES; page++) {
      const raw = await this.eskiz.messagesByDispatch(dispatchId, page);
      if (raw == null) return null;
      const { rows, hasMore } = parseDispatchMessages(raw);
      for (const m of rows) {
        if (m.price !== null) prices.set(m.userSmsId, m.price);
      }
      if (!hasMore || !rows.length) break;
    }
    if (sent === 0 || prices.size < sent) return null;
    let sum = 0;
    for (const v of prices.values()) sum += v;
    return Math.round(sum);
  }

  /** Eskiz callback'i — faqat yetkazish holati; pulga TEGMAYDI. */
  async applyCallback(
    token: string,
    body: { user_sms_id?: unknown; status?: unknown },
  ) {
    if (token !== this.callbackToken()) return false;
    await this.applyStatus(String(body.user_sms_id ?? ''), body.status);
    // Oxirgi hisobot bo'lsa — yakun shu zahoti (javobni kutdirmaydi).
    void this.settleDue().catch((err) =>
      this.logger.warn(`SMS xabarnoma yakuni: ${String(err)}`),
    );
    return true;
  }

  /**
   * Bitta SMS holati (callback yoki Eskiz ro'yxatidan). `userSmsId` — `ref`
   * (raqam); eski qatorlar uchun uuid ham. Eskiz SMS'ni bilsa u KETGAN:
   * «noma'lum» bo'lsa kamida «ketdi» bo'ladi. Pulga TEGMAYDI.
   */
  private async applyStatus(
    userSmsId: string,
    rawStatus: unknown,
  ): Promise<void> {
    const byRef = /^\d{1,12}$/.test(userSmsId);
    if (!byRef && !/^[0-9a-f-]{36}$/i.test(userSmsId)) return;
    const eskiz = String(rawStatus ?? '').slice(0, 24);
    const st = deliveryStatusOf(eskiz);
    await this.db.query(
      `UPDATE promo_sms_deliveries
          SET eskiz_status = COALESCE($2, eskiz_status),
              status = COALESCE($3, CASE WHEN status = 'unknown' THEN 'submitted' ELSE status END)
        WHERE ${byRef ? 'ref = $1::bigint' : 'id = $1::uuid'}
          AND status IN ('submitted','unknown','delivered','failed')`,
      [userSmsId, eskiz || null, st],
    );
  }

  /**
   * Rejaga qo'yilgandan keyin matn Eskiz'da «topilmadi» yoki rad etilgan
   * bo'lishi mumkin — Eskiz uni yubormaydi. Matn tizimdan o'chirilgan bo'lsa
   * (`template_id` NULL) tarqatma o'z nusxasi bilan ketadi: o'chirish Eskiz'dagi
   * tasdiqni bekor qilmaydi (Eskiz API'sida o'chirish yo'q).
   */
  async templateStillApproved(
    c: Pick<CampaignRow, 'template_id' | 'full'>,
  ): Promise<boolean> {
    if (!c.template_id) return true;
    const [t] = (await this.db.query(
      `SELECT moderation, full_text AS full FROM promo_sms_templates WHERE id = $1`,
      [c.template_id],
    )) as { moderation: string | null; full: string | null }[];
    if (!t) return true;
    return t.moderation === 'approved' && t.full === c.full;
  }

  /** SMS nomi o'zgargan bo'lsa tasdiqlangan matn endi boshqacha bo'lardi. */
  async textStillValid(
    c: Pick<CampaignRow, 'company_id' | 'text' | 'full'>,
  ): Promise<boolean> {
    const [co] = (await this.db.query(
      `SELECT name, sms_name AS "smsName" FROM companies WHERE id = $1`,
      [c.company_id],
    )) as { name: string; smsName: string | null }[];
    return (
      composePromoSms({ senderName: smsSenderName(co), text: c.text }) ===
      c.full
    );
  }
}
