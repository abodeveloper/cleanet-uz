import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { createHash } from 'crypto';
import { DataSource } from 'typeorm';
import { getJwtSecret } from '../../config/jwt.config';
import { announcementPhase, botSendTime, isBotQuietHour } from '../announcements/announcement-rules';
import { audienceSql } from '../announcements/announcements.service';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import { SmsBalanceService } from '../sms-balance/sms-balance.service';
import { estimatePromoCost, withMarkup } from '../sms-balance/sms-balance-rules';
import { smsSenderName, smsSegments } from '../sms/customer-sms';
import { CustomerSmsService } from '../sms/customer-sms.service';
import { EskizSmsService } from '../sms/eskiz-sms.service';
import {
  composePromoSms,
  deliveryStatusOf,
  parseDispatchSpent,
  promoSmsRecipientSql,
  PROMO_SMS_BATCH,
  PROMO_SMS_MONTHLY_MAX,
  PROMO_SMS_SETTLE_AFTER_HOURS,
  PROMO_SMS_WINDOW_DAYS,
} from './announcement-sms-rules';

/** TypeORM Postgres'da `UPDATE … RETURNING` — `[qatorlar, soni]`. */
function rowsOf<T>(raw: unknown): T[] {
  return (Array.isArray(raw) && Array.isArray(raw[0]) ? raw[0] : raw) as T[];
}

type AnnRow = {
  id: string;
  company_id: string;
  audience: 'all' | 'customers' | 'prospects';
  sms_full: string | null;
  sms_moderation: string | null;
  sms_dispatch_id: number | null;
  status: string;
  starts_at: Date;
  ends_at: Date | null;
};

/**
 * E'lon SMS'ini YUBORISH. Pul: boshlashda taxmin band qilinadi (ref = e'lon
 * id — bitta e'lon bitta marta), 48 soatdan keyin Eskiz'ning haqiqiy
 * xarajati + ustama bilan yakunlanadi, hech narsa ketmasa qaytadi.
 * Ketgan SMS qaytarib bo'lmaydi: Eskiz javob bermasa qatorlar «noma'lum»
 * bo'ladi va HECH QACHON qayta yuborilmaydi.
 *
 * Faqat production'da (yoki `ANNOUNCEMENT_SMS_DEV=1`) — lokal bazada haqiqiy
 * Eskiz kalitlari bor, sinov e'loni haqiqiy mijozlarga ketardi.
 */
@Injectable()
export class AnnouncementSmsSenderService {
  private readonly logger = new Logger(AnnouncementSmsSenderService.name);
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
    return process.env.NODE_ENV === 'production' || process.env.ANNOUNCEMENT_SMS_DEV === '1';
  }

  /** Callback manzili uchun maxfiy kalit (Eskiz callback'i imzolanmaydi). */
  callbackToken(): string {
    return createHash('sha256').update(`${getJwtSecret(this.config)}:eskiz-callback`).digest('hex').slice(0, 32);
  }

  // ── Rahbar amallari ────────────────────────────────────────────────

  async schedule(companyId: string, id: string, sendAt: Date | null) {
    const [a] = (await this.db.query(
      `SELECT id, company_id, status, starts_at, ends_at, sms_full, sms_moderation, sms_status
         FROM announcements WHERE id = $1 AND company_id = $2`,
      [id, companyId],
    )) as (AnnRow & { sms_status: string | null })[];
    if (!a) throw new NotFoundException('E‘lon topilmadi');
    if (a.status !== 'published' || announcementPhase({ status: 'published', startsAt: new Date(a.starts_at), endsAt: a.ends_at ? new Date(a.ends_at) : null }) === 'ended') {
      throw new BadRequestException({ message: 'Avval e’lonni e’lon qiling', code: 'PROMO_SMS_NOT_PUBLISHED' });
    }
    if (a.sms_moderation !== 'approved' || !a.sms_full || !(await this.textStillValid(companyId, a.sms_full))) {
      throw new BadRequestException({ message: 'SMS matni Eskiz’da tasdiqlanmagan', code: 'PROMO_SMS_NOT_APPROVED' });
    }
    if (a.sms_status === 'sending' || a.sms_status === 'sent') {
      throw new BadRequestException({ message: 'Bu e’lon SMS’i allaqachon yuborilgan', code: 'PROMO_SMS_ALREADY' });
    }
    const at = botSendTime(sendAt && sendAt.getTime() > Date.now() ? sendAt : new Date());
    await this.db.query(
      `UPDATE announcements SET sms_status = 'scheduled', sms_send_at = $3, sms_error = NULL
        WHERE id = $1 AND company_id = $2`,
      [id, companyId, at],
    );
  }

  async cancel(companyId: string, id: string) {
    await this.db.query(
      `UPDATE announcements SET sms_status = 'cancelled', sms_error = 'by_owner'
        WHERE id = $1 AND company_id = $2 AND sms_status = 'scheduled'`,
      [id, companyId],
    );
  }

  /** Yuborish holati — forma va natija uchun. */
  async progress(id: string) {
    const [row] = (await this.db.query(
      `SELECT COUNT(*) FILTER (WHERE status = 'pending') AS pending,
              COUNT(*) FILTER (WHERE status IN ('submitted','delivered','failed','unknown')) AS sent,
              COUNT(*) FILTER (WHERE status = 'delivered') AS delivered,
              COUNT(*) FILTER (WHERE status = 'failed') AS failed,
              COUNT(*) FILTER (WHERE status = 'skipped') AS skipped
         FROM announcement_sms_deliveries WHERE announcement_id = $1`,
      [id],
    )) as Record<string, string>[];
    const n = (k: string) => Number(row?.[k] ?? 0);
    return { pending: n('pending'), sent: n('sent'), delivered: n('delivered'), failed: n('failed'), skipped: n('skipped') };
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
      this.logger.warn(`E'lon SMS navbati: ${String(err)}`);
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
      this.logger.warn(`E'lon SMS yakuni: ${String(err)}`);
    }
  }

  /** Vaqti kelgan e'lonni boshlash: tekshiruv → pul band → auditoriya surati. */
  async startDue(): Promise<void> {
    const due = rowsOf<AnnRow>(
      await this.db.query(
        `UPDATE announcements a SET sms_status = 'sending', sms_started_at = now()
          WHERE a.id IN (
            SELECT id FROM announcements
             WHERE sms_status = 'scheduled' AND sms_send_at <= now()
             LIMIT 3 FOR UPDATE SKIP LOCKED)
        RETURNING a.id, a.company_id, a.audience, a.sms_full, a.sms_moderation, a.status, a.starts_at, a.ends_at`,
      ),
    );
    for (const a of due) {
      const problem = await this.prepare(a);
      if (problem) {
        await this.db.query(
          `UPDATE announcements SET sms_status = 'cancelled', sms_error = $2, sms_finished_at = now() WHERE id = $1`,
          [a.id, problem],
        );
        this.logger.warn(`E'lon SMS boshlanmadi: ${a.id} — ${problem}`);
      }
    }
  }

  /** `null` — boshlandi; aks holda sabab kodi. */
  private async prepare(a: AnnRow): Promise<string | null> {
    if (a.status !== 'published') return 'not_published';
    if (a.ends_at && new Date(a.ends_at).getTime() <= Date.now()) return 'ended';
    if (a.sms_moderation !== 'approved' || !a.sms_full) return 'not_approved';
    if (!(await this.textStillValid(a.company_id, a.sms_full))) return 'text_changed';
    const policy = await this.customerSms.policy(a.company_id);
    if (policy.off) return 'sms_off';

    const where = this.recipientsWhere(a.audience, policy.alsoTelegram);
    const [cnt] = (await this.db.query(
      `SELECT COUNT(*) AS n FROM customers c WHERE c.company_id = $1 AND ${where}`,
      [a.company_id],
    )) as { n: string }[];
    const total = Number(cnt?.n ?? 0);
    if (total === 0) return 'no_recipients';

    const cfg = await this.platform.getSmsBalanceConfig();
    const parts = smsSegments(a.sms_full);
    const eskizCost = parts * total * cfg.partPrice;
    // Umumiy Eskiz balansida kirish kodlari uchun zaxira qolishi shart.
    const eskizBalance = await this.eskiz.getLimit();
    if (eskizBalance === null || eskizBalance - eskizCost < cfg.serviceReserve) return 'eskiz_low';

    const estimate = estimatePromoCost({ parts: parts * total, eskizPartPrice: cfg.partPrice, markupPct: cfg.markupPct });
    if (!(await this.balance.reserve(a.company_id, a.id, estimate, 'E‘lon SMS'))) return 'balance';

    try {
      await this.db.transaction(async (m) => {
        await m.query(
          `INSERT INTO announcement_sms_deliveries (announcement_id, company_id, customer_id, parts)
           SELECT $1, c.company_id, c.id, $3 FROM customers c
            WHERE c.company_id = $2 AND ${where}
           ON CONFLICT (announcement_id, customer_id) DO NOTHING`,
          [a.id, a.company_id, parts],
        );
        const [seq] = (await m.query(`SELECT nextval('announcement_sms_dispatch_seq') AS v`)) as { v: string }[];
        await m.query(
          `UPDATE announcements SET sms_dispatch_id = $2, sms_total =
             (SELECT COUNT(*) FROM announcement_sms_deliveries WHERE announcement_id = $1),
             sms_reserved = $3
           WHERE id = $1`,
          [a.id, Number(seq.v), estimate],
        );
      });
    } catch (err) {
      await this.balance.release(a.company_id, a.id);
      throw err;
    }
    return null;
  }

  async sendBatches(): Promise<void> {
    const anns = (await this.db.query(
      `SELECT id, company_id, sms_full, sms_dispatch_id FROM announcements
        WHERE sms_status = 'sending' AND sms_dispatch_id IS NOT NULL
        ORDER BY sms_started_at LIMIT 3`,
    )) as Pick<AnnRow, 'id' | 'company_id' | 'sms_full' | 'sms_dispatch_id'>[];
    for (const a of anns) await this.sendBatch(a);
  }

  private async sendBatch(a: Pick<AnnRow, 'id' | 'company_id' | 'sms_full' | 'sms_dispatch_id'>) {
    // Navbatda turganida rozilik olinib qolgan bo'lishi mumkin — o'tkazib yuboriladi.
    await this.db.query(
      `UPDATE announcement_sms_deliveries d SET status = 'skipped', error = 'no_consent'
         FROM customers c
        WHERE d.announcement_id = $1 AND d.status = 'pending' AND c.id = d.customer_id
          AND NOT ${promoSmsRecipientSql('c')}`,
      [a.id],
    );
    // Avval «ketdi» deb belgilanadi, keyin so'rov: javobsiz qolsa qayta yuborilmaydi.
    const batch = rowsOf<{ id: string; customer_id: string }>(
      await this.db.query(
        `UPDATE announcement_sms_deliveries d SET status = 'submitted', submitted_at = now()
          WHERE d.id IN (
            SELECT id FROM announcement_sms_deliveries
             WHERE announcement_id = $1 AND status = 'pending'
             ORDER BY created_at LIMIT ${PROMO_SMS_BATCH}
             FOR UPDATE SKIP LOCKED)
        RETURNING d.id, d.customer_id`,
        [a.id],
      ),
    );
    if (!batch.length) {
      await this.db.query(
        `UPDATE announcements SET sms_status = 'sent', sms_finished_at = now()
          WHERE id = $1 AND sms_status = 'sending'
            AND NOT EXISTS (SELECT 1 FROM announcement_sms_deliveries WHERE announcement_id = $1 AND status = 'pending')`,
        [a.id],
      );
      return;
    }
    const phones = (await this.db.query(
      `SELECT id, phone_number FROM customers WHERE id = ANY($1)`,
      [batch.map((b) => b.customer_id)],
    )) as { id: string; phone_number: string }[];
    const phoneOf = new Map(phones.map((p) => [p.id, p.phone_number]));
    const base = await this.platform.getPublicApiBaseUrl();
    const callbackUrl = base ? `${base.replace(/\/+$/, '')}/sms/eskiz-callback/${this.callbackToken()}` : null;
    try {
      const res = await this.eskiz.sendBatch({
        messages: batch.map((b) => ({ userSmsId: b.id, to: phoneOf.get(b.customer_id) ?? '', text: a.sms_full! })),
        dispatchId: a.sms_dispatch_id!,
        callbackUrl,
      });
      if (!res) {
        // SMS o'chirilgan / sozlanmagan — hech narsa ketmadi, navbatga qaytadi.
        await this.db.query(
          `UPDATE announcement_sms_deliveries SET status = 'pending', submitted_at = NULL WHERE id = ANY($1)`,
          [batch.map((b) => b.id)],
        );
      }
    } catch (err) {
      await this.db.query(
        `UPDATE announcement_sms_deliveries SET status = 'unknown', error = $2 WHERE id = ANY($1)`,
        [batch.map((b) => b.id), String(err).slice(0, 200)],
      );
      this.logger.error(`E'lon SMS partiyasi javobsiz: ${a.id} — ${String(err)}`);
    }
  }

  /** 48 soatdan keyin: Eskiz xarajati + ustama bilan yakun; hech narsa ketmagan bo'lsa — qaytarish. */
  async settleDue(): Promise<void> {
    const rows = (await this.db.query(
      `SELECT id, company_id, sms_dispatch_id, sms_status FROM announcements
        WHERE sms_status IN ('sent','cancelled') AND sms_settled_at IS NULL AND sms_reserved > 0
          AND sms_finished_at < now() - interval '${PROMO_SMS_SETTLE_AFTER_HOURS} hours'
        LIMIT 10`,
    )) as { id: string; company_id: string; sms_dispatch_id: number | null }[];
    const cfg = await this.platform.getSmsBalanceConfig();
    for (const a of rows) {
      const [p] = (await this.db.query(
        `SELECT COUNT(*) AS n FROM announcement_sms_deliveries
          WHERE announcement_id = $1 AND status IN ('submitted','delivered','failed','unknown')`,
        [a.id],
      )) as { n: string }[];
      if (Number(p?.n ?? 0) === 0 || a.sms_dispatch_id == null) {
        await this.balance.release(a.company_id, a.id);
        await this.db.query(`UPDATE announcements SET sms_settled_at = now(), sms_cost = 0 WHERE id = $1`, [a.id]);
        continue;
      }
      const raw = await this.eskiz.totalByDispatch(a.sms_dispatch_id);
      const spent = parseDispatchSpent(raw);
      await this.db.query(`UPDATE announcements SET sms_settle_raw = $2 WHERE id = $1`, [
        a.id,
        raw == null ? null : JSON.stringify(raw).slice(0, 4000),
      ]);
      if (spent === null) {
        // Javob tanilmadi — band qilingan pul joyida qoladi, xom javob saqlandi.
        this.logger.warn(`E'lon SMS yakuni: Eskiz javobi tanilmadi (${a.id})`);
        continue;
      }
      const actual = withMarkup(spent, cfg.markupPct);
      await this.balance.settle(a.company_id, a.id, actual);
      await this.db.query(`UPDATE announcements SET sms_settled_at = now(), sms_cost = $2 WHERE id = $1`, [a.id, actual]);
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
      `UPDATE announcement_sms_deliveries
          SET eskiz_status = $2, status = COALESCE($3, status)
        WHERE id = $1 AND status IN ('submitted','unknown','delivered','failed')`,
      [id, eskiz || null, st],
    );
    return true;
  }

  /** Oluvchi: rozi, auditoriyada, 30 kunda chegaradan oshmagan; Telegram tanlovi. */
  private recipientsWhere(audience: AnnRow['audience'], alsoTelegram: boolean): string {
    return `${promoSmsRecipientSql('c')} AND ${audienceSql(audience)}
      ${alsoTelegram ? '' : 'AND c.telegram_chat_id IS NULL'}
      AND (SELECT COUNT(*) FROM announcement_sms_deliveries d
            WHERE d.customer_id = c.id AND d.submitted_at > now() - interval '${PROMO_SMS_WINDOW_DAYS} days'
              AND d.status IN ('submitted','delivered','unknown')) < ${PROMO_SMS_MONTHLY_MAX}`;
  }

  /** Nom yoki telefon o'zgargan bo'lsa tasdiqlangan matn endi boshqacha bo'lardi. */
  private async textStillValid(companyId: string, full: string): Promise<boolean> {
    const [c] = (await this.db.query(
      `SELECT name, sms_name AS "smsName" FROM companies WHERE id = $1`,
      [companyId],
    )) as { name: string; smsName: string | null }[];
    const [a] = (await this.db.query(`SELECT sms_text FROM announcements WHERE sms_full = $1 AND company_id = $2 LIMIT 1`, [full, companyId])) as { sms_text: string | null }[];
    return composePromoSms({ senderName: smsSenderName(c), text: a?.sms_text }) === full;
  }
}
