import { In, IsNull, LessThanOrEqual, MoreThan, type Repository } from 'typeorm';
import type { Announcement } from '../../entities/announcement.entity';
import { stoppedPromoCheck } from '../promotions/promo-code-state';
import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_LIVE_MAX,
  ANNOUNCEMENT_REQUEST_DAYS,
  audienceFits,
} from './announcement-rules';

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

export type AnnouncementStatsRow = {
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
 * E'lon natijasi — sahifa ham, AI ham BITTA hisobdan. Servisda emas: AI moduli
 * e'lonlar modulini import qilsa bot moduli orqali aylana hosil bo'ladi.
 */
export function announcementStats(
  db: { query: (sql: string, params: unknown[]) => Promise<AnnouncementStatsRow[]> },
  companyId: string,
  id?: string,
): Promise<AnnouncementStatsRow[]> {
  return db.query(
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
    WHERE a.company_id = $1 AND a.article_id IS NULL ${id ? 'AND a.id = $2' : ''}`,
    id ? [companyId, id] : [companyId],
  );
}
