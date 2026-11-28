import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { localizedService, serviceItemKind } from '../../common/settings/service-catalog';
import { hasOrderSql } from '../../common/utils/customer-stage.util';
import { cyrillicDeep, newLatinDeep } from '../../common/utils/uz-cyrillic.util';
import { Announcement } from '../../entities/announcement.entity';
import { activeAnnouncements } from '../announcements/announcement-queries';
import { audienceFits } from '../announcements/announcement-rules';
import type { AppLocale } from '../telegram-bot/telegram-locale';
import type { CustomerAppContext, CustomerAppViewer } from './customer-app.service';

/**
 * Kabinetdagi e'lonlar — bosh sahifa karuseli va e'lon sahifasi. Faqat
 * amaldagi e'lon va faqat odamga atalgani (`audienceFits`); mehmon —
 * «hali buyurtma bermagan» deb hisoblanadi.
 */
@Injectable()
export class CustomerAppAnnouncementsService {
  constructor(
    private readonly db: DataSource,
    @InjectRepository(Announcement)
    private readonly repo: Repository<Announcement>,
  ) {}

  async list(v: CustomerAppViewer, app: AppLocale) {
    const companyId = v.kind === 'guest' ? v.companyId : v.ctx.companyId;
    const hasOrder = await this.hasOrder(v);
    const items = (await activeAnnouncements(this.repo, companyId)).filter((a) =>
      audienceFits(a.audience, hasOrder),
    );
    const out = items.map((a) => this.view(a, app));
    // Kirill va yangi alifbo — javob oxirida (Kabinetning boshqa javoblari kabi).
    return app === 'uz-cyrl' ? cyrillicDeep(out) : app === 'uz-new' ? newLatinDeep(out) : out;
  }

  async one(v: CustomerAppViewer, id: string, app: AppLocale) {
    const found = (await this.list(v, app)).find((a) => a.id === id);
    if (!found) throw new NotFoundException('E’lon topilmadi');
    return found;
  }

  /**
   * Ko'rdi / tugmani bosdi — bir odamga bitta qator. Mehmon sanalmaydi
   * (kim ekani noma'lum). Faqat shu korxonaning e'loni.
   */
  async seen(v: CustomerAppViewer, id: string, click: boolean) {
    if (v.kind === 'guest') return { ok: true as const };
    const { companyId, customerId } = v.ctx;
    const exists = await this.repo.count({ where: { id, companyId } });
    if (!exists) return { ok: true as const };
    await this.db.query(
      `INSERT INTO announcement_views (announcement_id, company_id, customer_id, clicked_at)
       VALUES ($1, $2, $3, CASE WHEN $4::boolean THEN now() END)
       ON CONFLICT (announcement_id, customer_id) DO UPDATE
         SET clicked_at = COALESCE(announcement_views.clicked_at, EXCLUDED.clicked_at)`,
      [id, companyId, customerId, click],
    );
    return { ok: true as const };
  }

  /**
   * Murojaat e'londan ochilgan formadan yuborildi — e'lon (nomi nusxa bilan)
   * murojaatga yoziladi va tugma bosilgani belgilanadi. Faqat shu korxonaning
   * e'loni va shu mijozning murojaati; avval boshqa e'lon yozilgan bo'lsa
   * tegilmaydi (birinchi manba).
   */
  async attachRequest(ctx: CustomerAppContext, announcementId: string, requestId: string) {
    const a = await this.repo.findOne({
      where: { id: announcementId, companyId: ctx.companyId },
      select: ['id', 'title'],
    });
    if (!a) return;
    await this.db.query(
      `UPDATE customer_order_requests SET announcement_id = $1, announcement_title = $2
        WHERE id = $3 AND company_id = $4 AND customer_id = $5 AND announcement_id IS NULL`,
      [a.id, a.title.slice(0, 120), requestId, ctx.companyId, ctx.customerId],
    );
    await this.seen({ kind: 'customer', ctx }, a.id, true);
  }

  private async hasOrder(v: CustomerAppViewer): Promise<boolean> {
    if (v.kind === 'guest') return false;
    const [row] = (await this.db.query(
      `SELECT ${hasOrderSql('c')} AS has FROM customers c WHERE c.id = $1 AND c.company_id = $2`,
      [v.ctx.customerId, v.ctx.companyId],
    )) as { has: boolean }[];
    return row?.has === true;
  }

  private view(a: Announcement, app: AppLocale) {
    const lang = app === 'en' ? 'en' : app === 'ru' ? 'ru' : 'uz';
    const service = a.service && a.service.isActive
      ? {
          id: a.service.id,
          name: localizedService(a.service, lang).itemName,
          // Rasmsiz e'londa buyum rasmi (gilam, ko'rpa…) shundan chiziladi.
          kind: serviceItemKind(a.service),
        }
      : null;
    return {
      id: a.id,
      kind: a.kind,
      title: a.title,
      body: a.body,
      photo: a.photo,
      button: a.button,
      service,
      startsAt: a.startsAt,
      endsAt: a.endsAt,
      pinned: a.pinned,
    };
  }
}
