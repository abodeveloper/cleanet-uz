import { In, IsNull, LessThanOrEqual, MoreThan, type Repository } from 'typeorm';
import type { Announcement } from '../../entities/announcement.entity';
import { stoppedPromoCheck } from '../promotions/promo-code-state';
import { ANNOUNCEMENT_AUDIENCES, ANNOUNCEMENT_LIVE_MAX, audienceFits } from './announcement-rules';

/**
 * Shu odam ko'radigan e'lonlar — Kabinet va botdagi AI BITTA so'rovdan:
 * e'lon qilingan, boshlangan, tugamagan, unga atalgan va kodi ishlaydigan.
 * Qadalgani birinchi, keyin eng yangisi.
 *
 * Auditoriya SO'ROVDA saralanadi: ilgari avval 10 ta olinib, keyin
 * saralanardi — boshqalarga atalgan e'lonlar joyni egallab, mijozniki
 * umuman chiqmay qolardi (2026-12-24).
 *
 * Oddiy funksiya, Nest servisi emas: bot moduli e'lonlar modulini import
 * qila olmaydi (u bot modulining `TelegramApiService` ini ishlatadi).
 */
export async function liveAnnouncementsFor(
  repo: Repository<Announcement>,
  companyId: string,
  hasOrder: boolean,
  now: Date = new Date(),
): Promise<Announcement[]> {
  const base = {
    companyId,
    status: 'published' as const,
    // Maqolaning bot xabari e'lon emas — maqola o'z bo'limida turadi.
    articleId: IsNull(),
    startsAt: LessThanOrEqual(now),
    audience: In(ANNOUNCEMENT_AUDIENCES.filter((a) => audienceFits(a, hasOrder))),
  };
  const items = await repo.find({
    where: [
      { ...base, endsAt: IsNull() },
      { ...base, endsAt: MoreThan(now) },
    ],
    relations: ['service'],
    order: { pinned: 'DESC', startsAt: 'DESC' },
    take: ANNOUNCEMENT_LIVE_MAX,
  });
  if (items.length === 0) return items;
  const promoStopped = await stoppedPromoCheck(repo.manager, companyId, now);
  return items.filter((a) => !promoStopped(`${a.title} ${a.body}`));
}
