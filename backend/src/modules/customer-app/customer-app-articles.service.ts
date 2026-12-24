import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { localizedService, serviceItemKind } from '../../common/settings/service-catalog';
import { cyrillicDeep, newLatinDeep } from '../../common/utils/uz-cyrillic.util';
import { Article } from '../../entities/article.entity';
import { ARTICLES_MAX, readMinutes } from '../articles/article-rules';
import type { AppLocale } from '../telegram-bot/telegram-locale';
import type { CustomerAppContext, CustomerAppViewer } from './customer-app.service';

const companyOf = (v: CustomerAppViewer) => (v.kind === 'guest' ? v.companyId : v.ctx.companyId);

/**
 * Kabinetdagi maqolalar — bosh sahifadagi «Foydali maslahatlar» va maqola
 * sahifasi. Hammaga (mehmonga ham) ochiq; faqat chiqarilgani ko'rinadi.
 */
@Injectable()
export class CustomerAppArticlesService {
  constructor(
    private readonly db: DataSource,
    @InjectRepository(Article)
    private readonly repo: Repository<Article>,
  ) {}

  async list(v: CustomerAppViewer, app: AppLocale) {
    const items = await this.repo.find({
      where: { companyId: companyOf(v), status: 'published' },
      relations: ['service'],
      order: { publishedAt: 'DESC' },
      take: ARTICLES_MAX,
    });
    return this.script(items.map((a) => this.card(a, app)), app);
  }

  async one(v: CustomerAppViewer, id: string, app: AppLocale) {
    const a = await this.repo.findOne({
      where: { id, companyId: companyOf(v), status: 'published' },
      relations: ['service'],
    });
    if (!a) throw new NotFoundException('Maqola topilmadi');
    return this.script({ ...this.card(a, app), sections: a.sections }, app);
  }

  /** O'qidi — bir odamga bitta qator. Mehmon sanalmaydi. */
  async seen(v: CustomerAppViewer, id: string) {
    if (v.kind === 'guest') return { ok: true as const };
    await this.db.query(
      `INSERT INTO article_views (article_id, company_id, customer_id)
       SELECT a.id, a.company_id, $3 FROM articles a
        WHERE a.id = $1 AND a.company_id = $2 AND a.status = 'published'
       ON CONFLICT (article_id, customer_id) DO NOTHING`,
      [id, v.ctx.companyId, v.ctx.customerId],
    );
    return { ok: true as const };
  }

  /** Murojaat maqola ostidagi formadan — nomi nusxa bilan yoziladi (birinchi manba qoladi). */
  async attachRequest(ctx: CustomerAppContext, articleId: string, requestId: string) {
    await this.db.query(
      `UPDATE customer_order_requests r SET article_id = a.id, article_title = a.title
         FROM articles a
        WHERE a.id = $1 AND a.company_id = $3
          AND r.id = $2 AND r.company_id = $3 AND r.customer_id = $4
          AND r.article_id IS NULL AND r.announcement_id IS NULL`,
      [articleId, requestId, ctx.companyId, ctx.customerId],
    );
    await this.seen({ kind: 'customer', ctx }, articleId);
  }

  private card(a: Article, app: AppLocale) {
    const lang = app === 'en' ? 'en' : app === 'ru' ? 'ru' : 'uz';
    return {
      id: a.id,
      title: a.title,
      summary: a.summary,
      photo: a.photo,
      minutes: readMinutes(a),
      publishedAt: a.publishedAt,
      service: a.service?.isActive
        ? {
            id: a.service.id,
            name: localizedService(a.service, lang).baseItemName,
            kind: serviceItemKind(a.service),
          }
        : null,
    };
  }

  private script<T>(out: T, app: AppLocale): T {
    return app === 'uz-cyrl' ? cyrillicDeep(out) : app === 'uz-new' ? newLatinDeep(out) : out;
  }
}
