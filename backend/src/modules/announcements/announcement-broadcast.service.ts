import { CompanyFeaturesService } from '../../common/services/company-features.service';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { resolveLocalUploadPath } from '../../common/utils/upload-files.util';
import type { Announcement } from '../../entities/announcement.entity';
import { stoppedPromoCheck } from '../promotions/promo-code-state';
import { customerAppUrl } from '../companies/company-telegram.util';
import { TelegramApiService } from '../telegram-bot/telegram-api.service';
import {
  BOT_BATCH_SIZE,
  BOT_MAX_ATTEMPTS,
  botButtons,
  botCaption,
  isBotQuietHour,
} from './announcement-rules';
import { audienceSql } from './announcements.service';

/** TypeORM Postgres'da `UPDATE … RETURNING` ni `[qatorlar, soni]` qaytaradi. */
function rowsOf<T>(raw: unknown): T[] {
  return (Array.isArray(raw) && Array.isArray(raw[0]) ? raw[0] : raw) as T[];
}

type DeliveryRow = { id: string; chat_id: string; attempts: number };
type AnnRow = {
  id: string;
  company_id: string;
  title: string;
  body: string;
  photo: string | null;
  button: Announcement['button'];
  service_id: string | null;
  article_id: string | null;
  ends_at: Date | null;
  token: string | null;
};

/**
 * E'lonni botga yuborish NAVBATI. Har 10 soniyada: vaqti kelgan e'lon
 * boshlanadi (auditoriya surati `announcement_deliveries` ga), keyin
 * kichik guruh (`BOT_BATCH_SIZE`) yuboriladi — Telegram tezlik chegarasi
 * (~30 xabar/soniya) oshmasin. Kechasi (21:00–09:00) hech narsa ketmaydi —
 * yarim qolgan yuborish ertalab davom etadi.
 *
 * Faqat production'da (yoki `ANNOUNCEMENT_BOT_DEV=1`): lokal bazada haqiqiy
 * bot tokeni bo'lishi mumkin va sinov e'loni haqiqiy mijozlarga ketardi.
 */
@Injectable()
export class AnnouncementBroadcastService {
  private readonly logger = new Logger(AnnouncementBroadcastService.name);
  private running = false;

  constructor(
    private readonly db: DataSource,
    private readonly api: TelegramApiService,
    private readonly features: CompanyFeaturesService,
  ) {}

  private enabled(): boolean {
    return process.env.NODE_ENV === 'production' || process.env.ANNOUNCEMENT_BOT_DEV === '1';
  }

  @Cron('*/10 * * * * *')
  async tick(): Promise<void> {
    if (!this.enabled() || this.running || isBotQuietHour(new Date())) return;
    this.running = true;
    try {
      await this.startDue();
      await this.sendBatches();
    } catch (err) {
      this.logger.warn(`E'lon navbati: ${String(err)}`);
    } finally {
      this.running = false;
    }
  }

  /**
   * Vaqti kelgan e'lonni boshlash. Muddati o'tgani ham olinadi va `sendBatch`
   * uni bekor qiladi — aks holda «Yuboriladi: …» holatida osilib qolardi.
   */
  async startDue(): Promise<void> {
    const due = rowsOf<{ id: string; company_id: string; audience: Announcement['audience'] }>(
      await this.db.query(
        `UPDATE announcements a
            SET bot_status = 'sending', bot_started_at = now()
          WHERE a.id IN (
            SELECT id FROM announcements
             WHERE bot_status = 'scheduled' AND status = 'published'
               AND bot_send_at <= now()
             LIMIT 5
             FOR UPDATE SKIP LOCKED)
        RETURNING a.id, a.company_id, a.audience`,
      ),
    );
    for (const a of due) {
      await this.db.transaction(async (m) => {
        await m.query(
          `INSERT INTO announcement_deliveries (announcement_id, company_id, customer_id, chat_id)
           SELECT $1, c.company_id, c.id, c.telegram_chat_id
             FROM customers c
            WHERE c.company_id = $2 AND c.is_active = true
              AND c.telegram_chat_id IS NOT NULL AND c.promo_opt_out_at IS NULL
              AND ${audienceSql(a.audience)}
           ON CONFLICT (announcement_id, chat_id) DO NOTHING`,
          [a.id, a.company_id],
        );
        await m.query(
          `UPDATE announcements SET bot_total =
             (SELECT COUNT(*) FROM announcement_deliveries WHERE announcement_id = $1)
           WHERE id = $1`,
          [a.id],
        );
      });
    }
  }

  async sendBatches(): Promise<void> {
    const anns = (await this.db.query(
      `SELECT a.id, a.company_id, a.title, a.body, a.photo, a.button, a.service_id, a.article_id, a.ends_at,
              co.telegram_bot_token AS token
         FROM announcements a JOIN companies co ON co.id = a.company_id
        WHERE a.bot_status = 'sending'
        ORDER BY a.bot_started_at
        LIMIT 3`,
    )) as AnnRow[];
    for (const a of anns) await this.sendBatch(a);
  }

  private async sendBatch(a: AnnRow): Promise<void> {
    const token = a.token?.trim();
    if (!token) {
      // Bot uzilgan — yuborib bo'lmaydi, navbat yopiladi.
      await this.finish(a.id, 'cancelled');
      return;
    }
    // Yuborish ertalabga qolishi mumkin: muddati o'tgan yoki aksiyasi
    // to'xtagan e'lon qolganlarga YUBORILMAYDI.
    const over = a.ends_at !== null && new Date(a.ends_at) <= new Date();
    if (over || (await stoppedPromoCheck(this.db, a.company_id))(`${a.title} ${a.body}`)) {
      await this.finish(a.id, 'cancelled');
      return;
    }
    const batch = rowsOf<DeliveryRow>(
      await this.db.query(
        `UPDATE announcement_deliveries d
            SET claimed_at = now(), attempts = d.attempts + 1
          WHERE d.id IN (
            SELECT id FROM announcement_deliveries
             WHERE announcement_id = $1 AND status = 'pending'
               AND (claimed_at IS NULL OR claimed_at < now() - interval '2 minutes')
             ORDER BY created_at
             LIMIT ${BOT_BATCH_SIZE}
             FOR UPDATE SKIP LOCKED)
        RETURNING d.id, d.chat_id, d.attempts`,
        [a.id],
      ),
    );
    if (batch.length === 0) {
      const [left] = (await this.db.query(
        `SELECT COUNT(*) AS n FROM announcement_deliveries
          WHERE announcement_id = $1 AND status = 'pending'`,
        [a.id],
      )) as { n: string }[];
      if (Number(left?.n ?? 0) === 0) await this.finish(a.id, 'sent');
      return;
    }
    const locales = await this.localesOf(batch.map((b) => b.chat_id));
    const appUrl = (await this.features.has(a.company_id, 'kabinet'))
      ? customerAppUrl(process.env.FRONTEND_URL, a.company_id)
      : null;
    const photoPath = resolveLocalUploadPath(a.photo);
    const ann = {
      id: a.id,
      title: a.title,
      body: a.body,
      endsAt: a.ends_at ? new Date(a.ends_at) : null,
      button: a.button,
      serviceId: a.service_id,
      articleId: a.article_id,
    };
    for (const [i, d] of batch.entries()) {
      const locale = locales.get(d.chat_id) === 'ru' ? 'ru' : 'uz';
      const result = await this.api.sendAnnouncement(d.chat_id, {
        photoPath,
        caption: botCaption(ann, locale),
        replyMarkup: { inline_keyboard: botButtons(ann, appUrl, locale) },
        token,
      });
      if (result === 'sent') {
        await this.db.query(
          `UPDATE announcement_deliveries SET status = 'sent', sent_at = now(), error = NULL WHERE id = $1`,
          [d.id],
        );
      } else if (result === 'blocked') {
        await this.db.query(
          `UPDATE announcement_deliveries SET status = 'blocked', error = 'blocked' WHERE id = $1`,
          [d.id],
        );
      } else if (result === 'failed' || (result === 'retry' && d.attempts >= BOT_MAX_ATTEMPTS)) {
        await this.db.query(
          `UPDATE announcement_deliveries SET status = 'failed', error = $2 WHERE id = $1`,
          [d.id, result],
        );
      } else {
        // To'xtaymiz: hali urinilmaganlar bo'shatiladi va urinishi sanalmaydi.
        // Tezlik chegarasida (`slow`) shu mijoz ham — u aybdor emas; server
        // xatosida esa u 2 daqiqadan keyin (`claimed_at`) qayta uriladi.
        const untouched = batch.slice(result === 'slow' ? i : i + 1).map((x) => x.id);
        await this.db.query(
          `UPDATE announcement_deliveries SET claimed_at = NULL, attempts = attempts - 1
            WHERE id = ANY($1::uuid[])`,
          [untouched],
        );
        break;
      }
      await new Promise((r) => setTimeout(r, 60));
    }
  }

  private async finish(id: string, status: 'sent' | 'cancelled'): Promise<void> {
    await this.db.query(
      `UPDATE announcements SET bot_status = $2, bot_finished_at = now()
        WHERE id = $1 AND bot_status = 'sending'`,
      [id, status],
    );
    if (status === 'cancelled') {
      await this.db.query(
        `UPDATE announcement_deliveries SET status = 'skipped' WHERE announcement_id = $1 AND status = 'pending'`,
        [id],
      );
    }
  }

  private async localesOf(chatIds: string[]): Promise<Map<string, string>> {
    if (chatIds.length === 0) return new Map();
    const rows = (await this.db.query(
      `SELECT chat_id, locale FROM telegram_chat_prefs WHERE chat_id = ANY($1)`,
      [chatIds],
    )) as { chat_id: string; locale: string }[];
    return new Map(rows.map((r) => [r.chat_id, r.locale]));
  }
}
