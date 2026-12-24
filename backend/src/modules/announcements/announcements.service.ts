import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { unlink } from 'fs/promises';
import { DataSource, Repository } from 'typeorm';
import { TenantService } from '../../common/services/tenant.service';
import { hasOrderSql } from '../../common/utils/customer-stage.util';
import { resolveLocalUploadPath } from '../../common/utils/upload-files.util';
import { Announcement, type AnnouncementAudience } from '../../entities/announcement.entity';
import { Company } from '../../entities/company.entity';
import { Service } from '../../entities/service.entity';
import { stoppedPromoCheck } from '../promotions/promo-code-state';
import { announcementUrlPrefix, saveAnnouncementPhoto } from './announcement-images';
import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_BODY_MAX,
  ANNOUNCEMENT_BOT_WEEKLY_MAX,
  ANNOUNCEMENT_BUTTONS,
  ANNOUNCEMENT_KINDS,
  ANNOUNCEMENT_REQUEST_DAYS,
  ANNOUNCEMENT_TITLE_MAX,
  type AnnouncementInput,
  announcementPhase,
  botSendTime,
  cleanText,
  pick,
} from './announcement-rules';

/** Auditoriya sharti (`c` — customers). Bosqich buyurtmalardan hisoblanadi. */
export function audienceSql(audience: AnnouncementAudience): string {
  if (audience === 'customers') return hasOrderSql('c');
  if (audience === 'prospects') return `NOT ${hasOrderSql('c')}`;
  return 'TRUE';
}

type StatsRow = {
  id: string;
  views: string;
  clicks: string;
  requests: string;
  orders: string;
  later: string;
  sent: string;
  blocked: string;
  failed: string;
  pending: string;
  opted_out: string;
};

/**
 * E'lonlar — rahbar yozadi, mijoz Kabinetda ko'radi, ixtiyoriy ravishda
 * botga yuboriladi (navbat — `AnnouncementBroadcastService`).
 */
@Injectable()
export class AnnouncementsService {
  constructor(
    private readonly tenant: TenantService,
    private readonly db: DataSource,
    @InjectRepository(Announcement)
    private readonly repo: Repository<Announcement>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
  ) {}

  uploadPhoto(buffer: Buffer | undefined) {
    if (!buffer?.length) throw new BadRequestException('Rasm fayli topilmadi');
    return saveAnnouncementPhoto(this.tenant.requireCompanyId(), buffer).then(
      (url) => ({ url }),
      () => {
        throw new BadRequestException('Rasmni o‘qib bo‘lmadi');
      },
    );
  }

  async list() {
    const companyId = this.tenant.requireCompanyId();
    const [items, stats, bot, promoStopped] = await Promise.all([
      this.repo.find({
        where: { companyId },
        relations: ['service'],
        order: { pinned: 'DESC', startsAt: 'DESC', createdAt: 'DESC' },
        take: 200,
      }),
      this.stats(companyId),
      this.botReady(companyId),
      stoppedPromoCheck(this.db, companyId),
    ]);
    const byId = new Map(stats.map((s) => [s.id, s]));
    return { botReady: bot, items: items.map((a) => this.view(a, promoStopped, byId.get(a.id))) };
  }

  async get(id: string) {
    const companyId = this.tenant.requireCompanyId();
    const item = await this.find(companyId, id, true);
    const [[stats], promoStopped] = await Promise.all([
      this.stats(companyId, id),
      stoppedPromoCheck(this.db, companyId),
    ]);
    return this.view(item, promoStopped, stats);
  }

  /**
   * Kimga boradi: hammasi, botga ulangan va voz kechmagan, ulanmagan, voz
   * kechgan. Forma «396 kishiga boradi» ni shundan aytadi.
   */
  async audience(audience: string) {
    const companyId = this.tenant.requireCompanyId();
    const a = pick(audience, ANNOUNCEMENT_AUDIENCES, 'all');
    const [row] = (await this.db.query(
      `SELECT COUNT(*) AS total,
              COUNT(*) FILTER (WHERE c.telegram_chat_id IS NOT NULL AND c.promo_opt_out_at IS NULL) AS bot,
              COUNT(*) FILTER (WHERE c.telegram_chat_id IS NULL) AS not_linked,
              COUNT(*) FILTER (WHERE c.telegram_chat_id IS NOT NULL AND c.promo_opt_out_at IS NOT NULL) AS opted_out
         FROM customers c
        WHERE c.company_id = $1 AND c.is_active = true AND ${audienceSql(a)}`,
      [companyId],
    )) as { total: string; bot: string; not_linked: string; opted_out: string }[];
    return {
      total: Number(row?.total ?? 0),
      bot: Number(row?.bot ?? 0),
      notLinked: Number(row?.not_linked ?? 0),
      optedOut: Number(row?.opted_out ?? 0),
    };
  }

  async create(input: AnnouncementInput, userId: string | null) {
    const companyId = this.tenant.requireCompanyId();
    const item = this.repo.create({ companyId, createdById: userId, botTotal: 0 });
    await this.apply(companyId, item, input, true);
    const saved = await this.repo.save(item);
    return this.get(saved.id);
  }

  async update(id: string, input: AnnouncementInput) {
    const companyId = this.tenant.requireCompanyId();
    const item = await this.find(companyId, id);
    const oldPhoto = item.photo;
    await this.apply(companyId, item, input, false);
    const saved = await this.repo.save(item);
    if (oldPhoto && oldPhoto !== saved.photo) await this.removeFile(oldPhoto);
    return this.get(saved.id);
  }

  /** Botga yuborishni to'xtatish — yuborilmaganlar yuborilmaydi. */
  async cancelBot(id: string) {
    const companyId = this.tenant.requireCompanyId();
    const item = await this.find(companyId, id);
    if (item.botStatus !== 'scheduled' && item.botStatus !== 'sending') {
      throw new BadRequestException('Botga yuborish allaqachon tugagan');
    }
    await this.db.transaction(async (m) => {
      await m.update(Announcement, { id, companyId }, {
        botStatus: 'cancelled',
        botFinishedAt: new Date(),
      });
      await m.query(
        `UPDATE announcement_deliveries SET status = 'skipped'
          WHERE announcement_id = $1 AND status = 'pending'`,
        [id],
      );
    });
    return this.get(id);
  }

  /** E'lonni tugatish — Kabinetdan darhol olinadi (botdagi xabar qoladi). */
  async end(id: string) {
    const companyId = this.tenant.requireCompanyId();
    const item = await this.find(companyId, id);
    const now = new Date();
    if (!item.endsAt || item.endsAt > now) item.endsAt = now;
    await this.repo.save(item);
    if (item.botStatus === 'scheduled' || item.botStatus === 'sending') return this.cancelBot(id);
    return this.get(id);
  }

  async remove(id: string) {
    const companyId = this.tenant.requireCompanyId();
    const item = await this.find(companyId, id);
    if (item.botStatus === 'sending') {
      throw new BadRequestException('Botga yuborilmoqda — avval to‘xtating');
    }
    await this.repo.delete({ id: item.id, companyId });
    if (item.photo) await this.removeFile(item.photo);
    return { ok: true as const };
  }

  // ─── Yordamchilar ────────────────────────────────────────────────────

  private async apply(
    companyId: string,
    item: Announcement,
    input: AnnouncementInput,
    isNew: boolean,
  ) {
    const was = { startsAt: item.startsAt?.getTime(), endsAt: item.endsAt?.getTime() };
    if (input.title !== undefined || isNew) {
      const title = cleanText(input.title, ANNOUNCEMENT_TITLE_MAX);
      if (!title) throw new BadRequestException('Sarlavhani yozing');
      item.title = title;
    }
    if (input.body !== undefined || isNew) item.body = cleanText(input.body, ANNOUNCEMENT_BODY_MAX);
    if (input.kind !== undefined || isNew) item.kind = pick(input.kind, ANNOUNCEMENT_KINDS, 'promo');
    if (input.button !== undefined || isNew) item.button = pick(input.button, ANNOUNCEMENT_BUTTONS, 'order');
    if (input.audience !== undefined || isNew) {
      item.audience = pick(input.audience, ANNOUNCEMENT_AUDIENCES, 'all');
    }
    if (input.pinned !== undefined || isNew) item.pinned = input.pinned === true;
    if (input.photo !== undefined) item.photo = input.photo ? this.ownPhoto(companyId, input.photo) : null;
    else if (isNew) item.photo = null;
    if (input.serviceId !== undefined || isNew) {
      item.serviceId = await this.ownService(companyId, input.serviceId ?? null);
    }
    if (input.status !== undefined || isNew) {
      item.status = input.status === 'published' ? 'published' : 'draft';
    }
    if (input.startsAt !== undefined || isNew) item.startsAt = this.date(input.startsAt) ?? new Date();
    if (input.endsAt !== undefined || isNew) item.endsAt = this.date(input.endsAt);
    // Muddat o'zgarmagan bo'lsa tekshirilmaydi: boshlanmasidan tugatilgan
    // e'lonning matnini ham tuzatib bo'lsin.
    const moved = item.startsAt.getTime() !== was.startsAt || item.endsAt?.getTime() !== was.endsAt;
    if (moved && item.endsAt && item.endsAt <= item.startsAt) {
      throw new BadRequestException('Tugash vaqti boshlanishidan keyin bo‘lsin');
    }
    if (input.sendToBot !== undefined || input.botSendAt !== undefined) {
      await this.applyBot(companyId, item, input);
    } else if (item.botStatus === null && item.botSendAt && item.status === 'published') {
      // Qoralamada belgilangan yuborish e'lon qilinganda rejaga tushadi.
      await this.applyBot(companyId, item, { sendToBot: true, botSendAt: item.botSendAt.toISOString() });
    } else if (item.botStatus === 'scheduled') {
      // Botga tegilmagan so'rov ham rejani buzmasin: qoralamaga qaytsa reja
      // niyatga aylanadi, muddat qisqarsa yuborish vaqti qayta tekshiriladi.
      if (item.status !== 'published') item.botStatus = null;
      else if (item.endsAt && item.botSendAt && item.botSendAt >= item.endsAt) {
        throw new BadRequestException('Botga yuborish vaqti e’lon tugashidan oldin bo‘lsin');
      }
    }
  }

  /**
   * Botga yuborish: yuborila boshlagan yoki tugagan bo'lsa o'zgarmaydi.
   * Qoralamada niyat `bot_send_at` da saqlanadi, rejaga e'lon qilinganda
   * tushadi. Haftalik chegara va bot ulanganligi shu yerda tekshiriladi.
   */
  private async applyBot(companyId: string, item: Announcement, input: AnnouncementInput) {
    if (item.botStatus === 'sending' || item.botStatus === 'sent') return;
    const want = input.sendToBot ?? (item.botSendAt !== null);
    if (!want) {
      item.botSendAt = null;
      if (item.botStatus === 'scheduled') item.botStatus = null;
      return;
    }
    const now = new Date();
    const asked = this.date(input.botSendAt ?? null) ?? item.startsAt;
    const at = botSendTime(asked > now ? asked : now);
    if (item.endsAt && at >= item.endsAt) {
      throw new BadRequestException('Botga yuborish vaqti e’lon tugashidan oldin bo‘lsin');
    }
    item.botSendAt = at;
    if (item.status !== 'published') {
      item.botStatus = null;
      return;
    }
    if (!(await this.botReady(companyId))) {
      throw new BadRequestException('Korxona boti ulanmagan — «Mijoz boti» sozlamasida ulang');
    }
    const [row] = (await this.db.query(
      `SELECT COUNT(*) AS n FROM announcements
        WHERE company_id = $1 AND id <> $2
          AND bot_status IN ('scheduled', 'sending', 'sent')
          AND COALESCE(bot_started_at, bot_send_at) > $3::timestamptz - interval '7 days'
          AND COALESCE(bot_started_at, bot_send_at) < $3::timestamptz + interval '7 days'`,
      [companyId, item.id ?? '00000000-0000-0000-0000-000000000000', at.toISOString()],
    )) as { n: string }[];
    if (Number(row?.n ?? 0) >= ANNOUNCEMENT_BOT_WEEKLY_MAX) {
      throw new BadRequestException(
        `Botga haftasiga ko‘pi bilan ${ANNOUNCEMENT_BOT_WEEKLY_MAX} ta e’lon yuboriladi — boshqa kunni tanlang yoki faqat Kabinetda qoldiring`,
      );
    }
    item.botStatus = 'scheduled';
  }

  private view(a: Announcement, promoStopped: (text: string) => boolean, s?: StatsRow) {
    const n = (v?: string) => Number(v ?? 0);
    const phase = announcementPhase(a);
    // Kodi ishlamaydigan e'lon mijozga ko'rinmaydi — rahbarda ham «Amalda» emas.
    const stopped =
      (phase === 'active' || phase === 'scheduled') && promoStopped(`${a.title} ${a.body}`);
    return {
      id: a.id,
      kind: a.kind,
      title: a.title,
      body: a.body,
      photo: a.photo,
      button: a.button,
      service: a.service ? { id: a.service.id, name: a.service.name } : null,
      serviceId: a.serviceId,
      audience: a.audience,
      status: a.status,
      phase: stopped ? 'ended' : phase,
      promoStopped: stopped,
      startsAt: a.startsAt,
      endsAt: a.endsAt,
      pinned: a.pinned,
      bot: {
        status: a.botStatus,
        sendAt: a.botSendAt,
        startedAt: a.botStartedAt,
        finishedAt: a.botFinishedAt,
        total: a.botTotal,
        sent: n(s?.sent),
        blocked: n(s?.blocked),
        failed: n(s?.failed),
        pending: n(s?.pending),
        optedOut: n(s?.opted_out),
      },
      // `requests` — aynan shu e'lon formasidan yuborilgan murojaatlar;
      // `later` — tugmani bosib, keyin boshqa yo'l bilan bog'langanlar (7 kun).
      stats: {
        views: n(s?.views),
        clicks: n(s?.clicks),
        requests: n(s?.requests),
        orders: n(s?.orders),
        later: n(s?.later),
      },
      createdAt: a.createdAt,
    };
  }

  /** Ko'rdi, bosdi, murojaat (e'lon formasidan), buyurtma, keyin bog'langan (7 kun), botga yetkazish. */
  private stats(companyId: string, id?: string): Promise<StatsRow[]> {
    return this.db.query(
      `SELECT a.id,
         (SELECT COUNT(*) FROM announcement_views v WHERE v.announcement_id = a.id) AS views,
         (SELECT COUNT(*) FROM announcement_views v WHERE v.announcement_id = a.id AND v.clicked_at IS NOT NULL) AS clicks,
         (SELECT COUNT(*) FROM customer_order_requests r
           WHERE r.announcement_id = a.id AND r.status NOT IN ('fake', 'merged')) AS requests,
         (SELECT COUNT(*) FROM customer_order_requests r
           WHERE r.announcement_id = a.id AND r.status = 'converted') AS orders,
         (SELECT COUNT(DISTINCT v.customer_id) FROM announcement_views v
            JOIN customer_order_requests r ON r.customer_id = v.customer_id AND r.company_id = v.company_id
             AND r.created_at >= v.clicked_at
             AND r.created_at < v.clicked_at + interval '${ANNOUNCEMENT_REQUEST_DAYS} days'
             AND r.status NOT IN ('fake', 'merged') AND r.source <> 'outreach'
             AND r.announcement_id IS DISTINCT FROM a.id
           WHERE v.announcement_id = a.id AND v.clicked_at IS NOT NULL
             AND NOT EXISTS (SELECT 1 FROM customer_order_requests x
                              WHERE x.announcement_id = a.id AND x.customer_id = v.customer_id)) AS later,
         (SELECT COUNT(*) FROM announcement_deliveries d WHERE d.announcement_id = a.id AND d.status = 'sent') AS sent,
         (SELECT COUNT(*) FROM announcement_deliveries d WHERE d.announcement_id = a.id AND d.status = 'blocked') AS blocked,
         (SELECT COUNT(*) FROM announcement_deliveries d WHERE d.announcement_id = a.id AND d.status = 'failed') AS failed,
         (SELECT COUNT(*) FROM announcement_deliveries d WHERE d.announcement_id = a.id AND d.status = 'pending') AS pending,
         (SELECT COUNT(*) FROM announcement_deliveries d WHERE d.announcement_id = a.id AND d.opted_out_at IS NOT NULL) AS opted_out
       FROM announcements a
      WHERE a.company_id = $1 ${id ? 'AND a.id = $2' : ''}`,
      id ? [companyId, id] : [companyId],
    );
  }

  private async botReady(companyId: string): Promise<boolean> {
    const c = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'telegramBotToken'],
    });
    return !!c?.telegramBotToken?.trim();
  }

  private async find(companyId: string, id: string, withService = false) {
    const item = await this.repo.findOne({
      where: { id, companyId },
      relations: withService ? ['service'] : [],
    });
    if (!item) throw new NotFoundException('E’lon topilmadi');
    return item;
  }

  private date(value: string | null | undefined): Date | null {
    if (!value) return null;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) throw new BadRequestException('Sana noto‘g‘ri');
    return d;
  }

  /** Faqat o'z korxonasi papkasiga yuklangan rasm — begona URL qabul qilinmaydi. */
  private ownPhoto(companyId: string, url: string): string {
    const clean = url.trim();
    if (
      !clean.startsWith(announcementUrlPrefix(companyId)) ||
      clean.includes('..') ||
      !resolveLocalUploadPath(clean)
    ) {
      throw new BadRequestException('Rasm topilmadi — qayta yuklang');
    }
    return clean;
  }

  private async ownService(companyId: string, serviceId: string | null) {
    if (!serviceId) return null;
    const exists = await this.serviceRepo.count({ where: { id: serviceId, companyId } });
    if (!exists) throw new BadRequestException('Xizmat topilmadi');
    return serviceId;
  }

  private async removeFile(url: string) {
    const path = resolveLocalUploadPath(url);
    if (path) await unlink(path).catch(() => undefined);
  }
}
