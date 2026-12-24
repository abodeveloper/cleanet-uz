import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { unlink } from 'fs/promises';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { serviceBaseItemName, serviceItemKind } from '../../common/settings/service-catalog';
import { TenantService } from '../../common/services/tenant.service';
import { resolveLocalUploadPath } from '../../common/utils/upload-files.util';
import { Announcement, type AnnouncementBotStatus } from '../../entities/announcement.entity';
import { Article } from '../../entities/article.entity';
import { Service } from '../../entities/service.entity';
import { SystemTextService } from '../ai-assistant/llm/system-text.service';
import { assertBotPlan, companyBotReady } from '../announcements/announcement-bot-plan';
import { botSendTime, cleanText } from '../announcements/announcement-rules';
import { articleUrlPrefix, saveArticlePhoto } from './article-images';
import {
  ARTICLE_AI_INSTRUCTION,
  ARTICLE_SUMMARY_MAX,
  ARTICLE_TITLE_MAX,
  ARTICLES_MAX,
  type ArticleDraft,
  type ArticleInput,
  articlePrompt,
  cleanSections,
  parseArticleDraft,
} from './article-rules';

type StatsRow = {
  id: string;
  views: string;
  requests: string;
  orders: string;
  bot_status: AnnouncementBotStatus | null;
  bot_send_at: Date | null;
  bot_total: number | null;
  bot_sent: string;
};

/**
 * Maqolalar — rahbar yozadi, mijoz Kabinetda o'qiydi, ixtiyoriy ravishda
 * botga qisqa xabar boradi. Bot xabari — `announcements` dagi yashirin qator
 * (`article_id`): navbat, tezlik chegarasi, voz kechish va haftalik limit
 * e'lonniki bilan BITTA. Rejected: maqolaga alohida navbat — ikkinchi nusxa
 * qoidalari vaqt o'tib ajralib ketardi.
 */
@Injectable()
export class ArticlesService {
  constructor(
    private readonly tenant: TenantService,
    private readonly db: DataSource,
    @InjectRepository(Article)
    private readonly repo: Repository<Article>,
    private readonly ai: SystemTextService,
  ) {}

  uploadPhoto(buffer: Buffer | undefined) {
    if (!buffer?.length) throw new BadRequestException('Rasm fayli topilmadi');
    return saveArticlePhoto(this.tenant.requireCompanyId(), buffer).then(
      (url) => ({ url }),
      () => {
        throw new BadRequestException('Rasmni o‘qib bo‘lmadi');
      },
    );
  }

  async list() {
    const companyId = this.tenant.requireCompanyId();
    const [items, stats, botReady] = await Promise.all([
      this.repo.find({
        where: { companyId },
        relations: ['service'],
        order: { publishedAt: 'DESC', createdAt: 'DESC' },
        take: ARTICLES_MAX,
      }),
      this.stats(companyId),
      companyBotReady(this.db, companyId),
    ]);
    const byId = new Map(stats.map((s) => [s.id, s]));
    return { botReady, items: items.map((a) => this.view(a, byId.get(a.id))) };
  }

  async get(id: string) {
    const companyId = this.tenant.requireCompanyId();
    const [item, [stats]] = await Promise.all([this.find(companyId, id), this.stats(companyId, id)]);
    return this.view(item, stats);
  }

  async create(input: ArticleInput, userId: string | null) {
    const companyId = this.tenant.requireCompanyId();
    if ((await this.repo.count({ where: { companyId } })) >= ARTICLES_MAX) {
      throw new BadRequestException(`Ko‘pi bilan ${ARTICLES_MAX} ta maqola — eskisini o‘chiring`);
    }
    const item = this.repo.create({ companyId, createdById: userId, sections: [], publishedAt: null });
    return this.save(companyId, item, input, true);
  }

  async update(id: string, input: ArticleInput) {
    const companyId = this.tenant.requireCompanyId();
    const item = await this.find(companyId, id);
    const before = this.photosOf(item);
    const saved = await this.save(companyId, item, input, false);
    const kept = new Set(this.photosOf(item));
    await Promise.all(before.filter((p) => !kept.has(p)).map((p) => this.removeFile(p)));
    return saved;
  }

  async remove(id: string) {
    const companyId = this.tenant.requireCompanyId();
    const item = await this.find(companyId, id);
    const bot = await this.db.getRepository(Announcement).findOne({ where: { companyId, articleId: id } });
    if (bot?.botStatus === 'sending') {
      throw new BadRequestException('Botga yuborilmoqda — tugagach o‘chiring');
    }
    await this.repo.delete({ id, companyId });
    await Promise.all(this.photosOf(item).map((p) => this.removeFile(p)));
    return { ok: true as const };
  }

  /**
   * «AI yozib bersin» — formaga QORALAMA qaytaradi, o'zi saqlamaydi va
   * chiqarmaydi: rahbar o'qib, tuzatib, keyin chiqaradi.
   */
  async aiDraft(topic: string, uiLocale?: string): Promise<ArticleDraft> {
    const companyId = this.tenant.requireCompanyId();
    const clean = cleanText(topic, 300);
    if (clean.length < 5) throw new BadRequestException('Avval mavzuni sarlavhaga yozing');
    const text = await this.ai.write(companyId, {
      label: 'Maqola',
      systemInstruction: ARTICLE_AI_INSTRUCTION,
      userText: articlePrompt(clean, uiLocale),
      accept: (t) => parseArticleDraft(t) !== null,
    });
    const draft = text ? parseArticleDraft(text) : null;
    if (!draft) {
      throw new BadRequestException(
        'AI hozir yoza olmadi: AI o‘chiq, oylik limiti tugagan yoki javob kelmadi. Birozdan keyin urinib ko‘ring yoki tayyor namunadan oling',
      );
    }
    return draft;
  }

  // ─── Yordamchilar ────────────────────────────────────────────────────

  private async save(companyId: string, item: Article, input: ArticleInput, isNew: boolean) {
    if (input.title !== undefined || isNew) {
      item.title = cleanText(input.title, ARTICLE_TITLE_MAX);
      if (!item.title) throw new BadRequestException('Sarlavhani yozing');
    }
    if (input.summary !== undefined || isNew) item.summary = cleanText(input.summary, ARTICLE_SUMMARY_MAX);
    if (input.photo !== undefined || isNew) {
      item.photo = input.photo ? this.ownPhoto(companyId, input.photo) : null;
    }
    if (input.sections !== undefined || isNew) {
      item.sections = cleanSections(input.sections, (url) => this.ownPhoto(companyId, url));
    }
    if (input.serviceId !== undefined || isNew) {
      item.serviceId = await this.ownService(companyId, input.serviceId ?? null);
      item.service = undefined;
    }
    if (input.status !== undefined || isNew) {
      item.status = input.status === 'published' ? 'published' : 'draft';
    }
    if (item.status === 'published') {
      if (!item.sections.some((s) => s.text)) {
        throw new BadRequestException('Maqola matnini yozing');
      }
      item.publishedAt ??= new Date();
    }
    const id = await this.db.transaction(async (m) => {
      const saved = await m.getRepository(Article).save(item);
      await this.planBot(m, companyId, saved, input.sendToBot);
      return saved.id;
    });
    return this.get(id);
  }

  /**
   * Bot xabari maqola bilan BIRGA saqlanadi: chiqarilsa rejaga tushadi (kechasi
   * bo'lsa — ertalab), yuborilguncha tahrir unga ham o'tadi, qoralamaga qaytsa
   * yoki o'chirgich olinsa — bekor. Yuborila boshlagani o'zgarmaydi.
   */
  private async planBot(m: EntityManager, companyId: string, a: Article, want?: boolean) {
    const repo = m.getRepository(Announcement);
    const row = await repo.findOne({ where: { companyId, articleId: a.id } });
    if (row && row.botStatus !== 'scheduled') return;
    const on = a.status === 'published' && (want ?? row !== null);
    if (!on) {
      if (row) await repo.delete({ id: row.id });
      return;
    }
    const now = new Date();
    const at = row?.botSendAt ?? botSendTime(now);
    if (!row) await assertBotPlan(m, companyId, null, at);
    await repo.save(
      repo.create({
        ...(row ?? { botTotal: 0, startsAt: now, createdById: a.createdById }),
        companyId,
        articleId: a.id,
        kind: 'news',
        title: a.title,
        body: a.summary,
        photo: a.photo,
        button: 'details',
        serviceId: a.serviceId,
        audience: 'all',
        status: 'published',
        endsAt: null,
        pinned: false,
        botStatus: 'scheduled',
        botSendAt: at,
      }),
    );
  }

  private view(a: Article, s?: StatsRow) {
    const n = (v?: string | number | null) => Number(v ?? 0);
    return {
      id: a.id,
      title: a.title,
      summary: a.summary,
      photo: a.photo,
      sections: a.sections,
      serviceId: a.serviceId,
      service: a.service ? { id: a.service.id, name: serviceBaseItemName(a.service), kind: serviceItemKind(a.service) } : null,
      status: a.status,
      publishedAt: a.publishedAt,
      createdAt: a.createdAt,
      bot: {
        status: s?.bot_status ?? null,
        sendAt: s?.bot_send_at ?? null,
        total: n(s?.bot_total),
        sent: n(s?.bot_sent),
      },
      // `orders` — maqola ostidagi formadan kelgan murojaatdan ochilgan buyurtmalar.
      stats: { views: n(s?.views), requests: n(s?.requests), orders: n(s?.orders) },
    };
  }

  private stats(companyId: string, id?: string): Promise<StatsRow[]> {
    return this.db.query(
      `SELECT a.id,
         (SELECT COUNT(*) FROM article_views v WHERE v.article_id = a.id) AS views,
         (SELECT COUNT(*) FROM customer_order_requests r
           WHERE r.article_id = a.id AND r.status NOT IN ('fake', 'merged')) AS requests,
         (SELECT COUNT(*) FROM customer_order_requests r
           WHERE r.article_id = a.id AND r.status = 'converted') AS orders,
         b.bot_status, b.bot_send_at, b.bot_total,
         (SELECT COUNT(*) FROM announcement_deliveries d
           WHERE d.announcement_id = b.id AND d.status = 'sent') AS bot_sent
       FROM articles a
       LEFT JOIN announcements b ON b.article_id = a.id AND b.company_id = a.company_id
      WHERE a.company_id = $1 ${id ? 'AND a.id = $2' : ''}`,
      id ? [companyId, id] : [companyId],
    );
  }

  private async find(companyId: string, id: string) {
    const item = await this.repo.findOne({ where: { id, companyId }, relations: ['service'] });
    if (!item) throw new NotFoundException('Maqola topilmadi');
    return item;
  }

  private photosOf(a: Article): string[] {
    return [a.photo, ...a.sections.map((s) => s.photo)].filter((p): p is string => !!p);
  }

  /** Faqat o'z korxonasi papkasiga yuklangan rasm — begona URL qabul qilinmaydi. */
  private ownPhoto(companyId: string, url: string): string {
    const clean = url.trim();
    if (
      !clean.startsWith(articleUrlPrefix(companyId)) ||
      clean.includes('..') ||
      !resolveLocalUploadPath(clean)
    ) {
      throw new BadRequestException('Rasm topilmadi — qayta yuklang');
    }
    return clean;
  }

  private async ownService(companyId: string, serviceId: string | null) {
    if (!serviceId) return null;
    const exists = await this.db.getRepository(Service).count({ where: { id: serviceId, companyId } });
    if (!exists) throw new BadRequestException('Xizmat topilmadi');
    return serviceId;
  }

  private async removeFile(url: string) {
    const path = resolveLocalUploadPath(url);
    if (path) await unlink(path).catch(() => undefined);
  }
}
