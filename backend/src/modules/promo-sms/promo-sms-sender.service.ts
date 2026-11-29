import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { createHash } from 'crypto';
import { DataSource } from 'typeorm';
import { getJwtSecret } from '../../config/jwt.config';
import { lapsedForStage } from '../ai-assistant/health/customer-health-rules';
import { loadCustomerHistories } from '../ai-assistant/health/customer-history.query';
import { botSendTime, isBotQuietHour } from '../announcements/announcement-rules';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { SmsBalanceService } from '../sms-balance/sms-balance.service';
import { estimatePromoCost, withMarkup } from '../sms-balance/sms-balance-rules';
import { smsSenderName, smsSegments } from '../sms/customer-sms';
import { CustomerSmsService } from '../sms/customer-sms.service';
import { EskizSmsService } from '../sms/eskiz-sms.service';
import { promoAudienceSql, sanitizePromoAudience, type PromoAudience } from './promo-sms-audience';
import {
  composePromoSms,
  deliveryStatusOf,
  parseDispatchSpent,
  promoSmsRecipientSql,
  PROMO_SMS_BATCH,
  PROMO_SMS_MONTHLY_MAX,
  PROMO_SMS_SETTLE_AFTER_HOURS,
  PROMO_SMS_WINDOW_DAYS,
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
  moderation: string | null;
  dispatch_id: number | null;
};

const EMPTY_PROGRESS = { pending: 0, sent: 0, delivered: 0, failed: 0, skipped: 0 };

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
@Injectable()
export class PromoSmsSenderService {
  private readonly logger = new Logger(PromoSmsSenderService.name);
  private running = false;

  constructor(
    private readonly db: DataSource,
    private readonly eskiz: EskizSmsService,
    private readonly customerSms: CustomerSmsService,
    private readonly balance: SmsBalanceService,
    private readonly platform: PlatformSettingsService,
    private readonly config: ConfigService,
  ) {}

  private enabled(): boolean {
    return process.env.NODE_ENV === 'production' || process.env.PROMO_SMS_DEV === '1';
  }

  /** Callback manzili uchun maxfiy kalit (Eskiz callback'i imzolanmaydi). */
  callbackToken(): string {
    return createHash('sha256').update(`${getJwtSecret(this.config)}:eskiz-callback`).digest('hex').slice(0, 32);
  }

  // ── Kimga ──────────────────────────────────────────────────────────

  /** Oluvchi sharti: rozi, tanlovda, 30 kunda chegaradan oshmagan; Telegram tanlovi. */
  async recipientsWhere(companyId: string, audience: PromoAudience, alsoTelegram = true): Promise<string> {
    const a = sanitizePromoAudience(audience);
    const lapsedIds =
      a.kind === 'lapsed'
        ? lapsedForStage(await loadCustomerHistories(this.db, companyId), new Date()).map((c) => c.id)
        : [];
    return `${promoSmsRecipientSql('c')} AND ${promoAudienceSql(a, 'c', lapsedIds)}
      ${alsoTelegram ? '' : 'AND c.telegram_chat_id IS NULL'}
      AND (SELECT COUNT(*) FROM promo_sms_deliveries d
            WHERE d.customer_id = c.id AND d.submitted_at > now() - interval '${PROMO_SMS_WINDOW_DAYS} days'
              AND d.status IN ('submitted','delivered','unknown')) < ${PROMO_SMS_MONTHLY_MAX}`;
  }

  async countRecipients(companyId: string, audience: PromoAudience): Promise<number> {
    const policy = await this.customerSms.policy(companyId);
    const where = await this.recipientsWhere(companyId, audience, policy.alsoTelegram);
    const [row] = (await this.db.query(
      `SELECT COUNT(*) AS n FROM customers c WHERE c.company_id = $1 AND ${where}`,
      [companyId],
    )) as { n: string }[];
    return Number(row?.n ?? 0);
  }

  // ── Rahbar amallari ────────────────────────────────────────────────

  async schedule(companyId: string, id: string, sendAt: Date | null) {
    const [c] = (await this.db.query(
      `SELECT id, company_id, text, full_text AS full, moderation, status FROM promo_sms_campaigns
        WHERE id = $1 AND company_id = $2`,
      [id, companyId],
    )) as (CampaignRow & { status: string })[];
    if (!c) throw new NotFoundException('Xabarnoma topilmadi');
    if (c.status === 'scheduled' || c.status === 'sending' || c.status === 'sent') {
      throw new BadRequestException({ message: 'Bu xabarnoma allaqachon rejalashtirilgan yoki yuborilgan', code: 'PROMO_SMS_ALREADY' });
    }
    if (c.moderation !== 'approved' || !c.full || !(await this.textStillValid(c))) {
      throw new BadRequestException({ message: 'SMS matni Eskiz’da tasdiqlanmagan', code: 'PROMO_SMS_NOT_APPROVED' });
    }
    const at = botSendTime(sendAt && sendAt.getTime() > Date.now() ? sendAt : new Date());
    await this.db.query(
      `UPDATE promo_sms_campaigns SET status = 'scheduled', send_at = $3, error = NULL, finished_at = NULL
        WHERE id = $1 AND company_id = $2`,
      [id, companyId, at],
    );
  }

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
              COUNT(*) FILTER (WHERE status = 'skipped') AS skipped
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
      if (!isBotQuietHour(new Date())) {
        await this.startDue();
        await this.sendBatches();
      }
    } catch (err) {
      this.logger.warn(`SMS xabarnoma navbati: ${String(err)}`);
    } finally {
      this.running = false;
    }
  }

  @Cron('7 * * * *')
  async settleTick(): Promise<void> {
    if (!this.enabled()) return;
    try {
      await this.settleDue();
    } catch (err) {
      this.logger.warn(`SMS xabarnoma yakuni: ${String(err)}`);
    }
  }

  /** Vaqti kelganini boshlash: tekshiruv → pul band → oluvchilar surati. */
  async startDue(): Promise<void> {
    const due = rowsOf<CampaignRow>(
      await this.db.query(
        `UPDATE promo_sms_campaigns c SET status = 'sending', started_at = now()
          WHERE c.id IN (
            SELECT id FROM promo_sms_campaigns
             WHERE status = 'scheduled' AND send_at <= now()
             LIMIT 3 FOR UPDATE SKIP LOCKED)
        RETURNING c.id, c.company_id, c.audience, c.text, c.full_text AS full, c.moderation`,
      ),
    );
    for (const c of due) {
      const problem = await this.prepare(c);
      if (problem) {
        await this.db.query(
          `UPDATE promo_sms_campaigns SET status = 'cancelled', error = $2, finished_at = now() WHERE id = $1`,
          [c.id, problem],
        );
        this.logger.warn(`SMS xabarnoma boshlanmadi: ${c.id} — ${problem}`);
      }
    }
  }

  /** `null` — boshlandi; aks holda sabab kodi. */
  private async prepare(c: CampaignRow): Promise<string | null> {
    if (c.moderation !== 'approved' || !c.full) return 'not_approved';
    if (!(await this.textStillValid(c))) return 'text_changed';
    const policy = await this.customerSms.policy(c.company_id);
    if (policy.off) return 'sms_off';

    const where = await this.recipientsWhere(c.company_id, c.audience, policy.alsoTelegram);
    const [cnt] = (await this.db.query(
      `SELECT COUNT(*) AS n FROM customers c WHERE c.company_id = $1 AND ${where}`,
      [c.company_id],
    )) as { n: string }[];
    const total = Number(cnt?.n ?? 0);
    if (total === 0) return 'no_recipients';

    const cfg = await this.platform.getSmsBalanceConfig();
    const parts = smsSegments(c.full);
    const eskizCost = parts * total * cfg.partPrice;
    // Umumiy Eskiz balansida kirish kodlari uchun zaxira qolishi shart.
    const eskizBalance = await this.eskiz.getLimit();
    if (eskizBalance === null || eskizBalance - eskizCost < cfg.serviceReserve) return 'eskiz_low';

    const estimate = estimatePromoCost({ parts: parts * total, eskizPartPrice: cfg.partPrice, markupPct: cfg.markupPct });
    if (!(await this.balance.reserve(c.company_id, c.id, estimate, 'SMS xabarnoma'))) return 'balance';

    try {
      await this.db.transaction(async (m) => {
        await m.query(
          `INSERT INTO promo_sms_deliveries (campaign_id, company_id, customer_id, parts)
           SELECT $1, c.company_id, c.id, $3 FROM customers c
            WHERE c.company_id = $2 AND ${where}
           ON CONFLICT (campaign_id, customer_id) DO NOTHING`,
          [c.id, c.company_id, parts],
        );
        const [seq] = (await m.query(`SELECT nextval('promo_sms_dispatch_seq') AS v`)) as { v: string }[];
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

  private async sendBatch(c: Pick<CampaignRow, 'id' | 'company_id' | 'full' | 'dispatch_id'>) {
    // Navbatda turganida rozilik olinib qolgan bo'lishi mumkin — o'tkazib yuboriladi.
    await this.db.query(
      `UPDATE promo_sms_deliveries d SET status = 'skipped', error = 'no_consent'
         FROM customers c
        WHERE d.campaign_id = $1 AND d.status = 'pending' AND c.id = d.customer_id
          AND NOT ${promoSmsRecipientSql('c')}`,
      [c.id],
    );
    // Avval «ketdi» deb belgilanadi, keyin so'rov: javobsiz qolsa qayta yuborilmaydi.
    const batch = rowsOf<{ id: string; customer_id: string }>(
      await this.db.query(
        `UPDATE promo_sms_deliveries d SET status = 'submitted', submitted_at = now()
          WHERE d.id IN (
            SELECT id FROM promo_sms_deliveries
             WHERE campaign_id = $1 AND status = 'pending'
             ORDER BY created_at LIMIT ${PROMO_SMS_BATCH}
             FOR UPDATE SKIP LOCKED)
        RETURNING d.id, d.customer_id`,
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
    const phones = (await this.db.query(`SELECT id, phone_number FROM customers WHERE id = ANY($1)`, [
      batch.map((b) => b.customer_id),
    ])) as { id: string; phone_number: string }[];
    const phoneOf = new Map(phones.map((p) => [p.id, p.phone_number]));
    const base = await this.platform.getPublicApiBaseUrl();
    const callbackUrl = base ? `${base.replace(/\/+$/, '')}/sms/eskiz-callback/${this.callbackToken()}` : null;
    try {
      const res = await this.eskiz.sendBatch({
        messages: batch.map((b) => ({ userSmsId: b.id, to: phoneOf.get(b.customer_id) ?? '', text: c.full! })),
        dispatchId: c.dispatch_id!,
        callbackUrl,
      });
      if (!res) {
        // SMS o'chirilgan / sozlanmagan — hech narsa ketmadi, navbatga qaytadi.
        await this.db.query(
          `UPDATE promo_sms_deliveries SET status = 'pending', submitted_at = NULL WHERE id = ANY($1)`,
          [batch.map((b) => b.id)],
        );
      }
    } catch (err) {
      await this.db.query(`UPDATE promo_sms_deliveries SET status = 'unknown', error = $2 WHERE id = ANY($1)`, [
        batch.map((b) => b.id),
        String(err).slice(0, 200),
      ]);
      this.logger.error(`SMS xabarnoma partiyasi javobsiz: ${c.id} — ${String(err)}`);
    }
  }

  /** 48 soatdan keyin: Eskiz xarajati + ustama bilan yakun; hech narsa ketmagan bo'lsa — qaytarish. */
  async settleDue(): Promise<void> {
    const rows = (await this.db.query(
      `SELECT id, company_id, dispatch_id FROM promo_sms_campaigns
        WHERE status IN ('sent','cancelled') AND settled_at IS NULL AND reserved > 0
          AND finished_at < now() - interval '${PROMO_SMS_SETTLE_AFTER_HOURS} hours'
        LIMIT 10`,
    )) as { id: string; company_id: string; dispatch_id: number | null }[];
    const cfg = await this.platform.getSmsBalanceConfig();
    for (const c of rows) {
      const [p] = (await this.db.query(
        `SELECT COUNT(*) AS n FROM promo_sms_deliveries
          WHERE campaign_id = $1 AND status IN ('submitted','delivered','failed','unknown')`,
        [c.id],
      )) as { n: string }[];
      if (Number(p?.n ?? 0) === 0 || c.dispatch_id == null) {
        await this.balance.release(c.company_id, c.id);
        await this.db.query(`UPDATE promo_sms_campaigns SET settled_at = now(), cost = 0 WHERE id = $1`, [c.id]);
        continue;
      }
      const raw = await this.eskiz.totalByDispatch(c.dispatch_id);
      const spent = parseDispatchSpent(raw);
      await this.db.query(`UPDATE promo_sms_campaigns SET settle_raw = $2 WHERE id = $1`, [
        c.id,
        raw == null ? null : JSON.stringify(raw).slice(0, 4000),
      ]);
      if (spent === null) {
        // Javob tanilmadi — band qilingan pul joyida qoladi, xom javob saqlandi.
        this.logger.warn(`SMS xabarnoma yakuni: Eskiz javobi tanilmadi (${c.id})`);
        continue;
      }
      const actual = withMarkup(spent, cfg.markupPct);
      await this.balance.settle(c.company_id, c.id, actual);
      await this.db.query(`UPDATE promo_sms_campaigns SET settled_at = now(), cost = $2 WHERE id = $1`, [c.id, actual]);
    }
  }

  /** Eskiz callback'i — faqat yetkazish holati; pulga TEGMAYDI. */
  async applyCallback(token: string, body: { user_sms_id?: unknown; status?: unknown }) {
    if (token !== this.callbackToken()) return false;
    const id = String(body.user_sms_id ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(id)) return true;
    const eskiz = String(body.status ?? '').slice(0, 24);
    const st = deliveryStatusOf(eskiz);
    await this.db.query(
      `UPDATE promo_sms_deliveries
          SET eskiz_status = $2, status = COALESCE($3, status)
        WHERE id = $1 AND status IN ('submitted','unknown','delivered','failed')`,
      [id, eskiz || null, st],
    );
    return true;
  }

  /** SMS nomi o'zgargan bo'lsa tasdiqlangan matn endi boshqacha bo'lardi. */
  private async textStillValid(c: Pick<CampaignRow, 'company_id' | 'text' | 'full'>): Promise<boolean> {
    const [co] = (await this.db.query(`SELECT name, sms_name AS "smsName" FROM companies WHERE id = $1`, [
      c.company_id,
    ])) as { name: string; smsName: string | null }[];
    return composePromoSms({ senderName: smsSenderName(co), text: c.text }) === c.full;
  }
}
