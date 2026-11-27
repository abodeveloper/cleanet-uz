import { IsNull, LessThanOrEqual, MoreThan, type Repository } from 'typeorm';
import type { Announcement } from '../../entities/announcement.entity';
import { ANNOUNCEMENT_KABINET_MAX } from './announcement-rules';

/**
 * Amaldagi e'lonlar — Kabinet, AI ma'lumoti va bot BITTA so'rovdan:
 * e'lon qilingan, boshlangan, tugamagan. Qadalgani birinchi, keyin eng
 * yangisi. Auditoriya bo'yicha saralash chaqiruvchida (`audienceFits`).
 *
 * Oddiy funksiya, Nest servisi emas: bot moduli e'lonlar modulini import
 * qila olmaydi (u bot modulining `TelegramApiService` ini ishlatadi).
 */
export function activeAnnouncements(
  repo: Repository<Announcement>,
  companyId: string,
  now: Date = new Date(),
): Promise<Announcement[]> {
  return repo.find({
    where: [
      { companyId, status: 'published', startsAt: LessThanOrEqual(now), endsAt: IsNull() },
      { companyId, status: 'published', startsAt: LessThanOrEqual(now), endsAt: MoreThan(now) },
    ],
    relations: ['service'],
    order: { pinned: 'DESC', startsAt: 'DESC' },
    take: ANNOUNCEMENT_KABINET_MAX,
  });
}
