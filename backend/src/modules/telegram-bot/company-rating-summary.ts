import type { Repository } from 'typeorm';
import type { Order } from '../../entities/order.entity';

/** Kichik namunada o'rtacha chiqarilmaydi (2 ta baho — «4,5» aldamchi). */
export const RATING_SUMMARY_MIN = 5;

/**
 * Korxona baholari xulosasi (365 kun) — faqat o'rtacha va soni, ism va izoh
 * YO'Q. Kabinet ham, mijoz AI ham SHU raqamni aytadi: ikki xil hisob bo'lsa
 * bot «4,8» desa Kabinet «4,7» ko'rsatardi.
 */
export async function companyRatingSummary(
  orderRepo: Repository<Order>,
  companyId: string,
): Promise<{ avg: number; count: number } | null> {
  const row = await orderRepo
    .createQueryBuilder('o')
    .select('AVG(o.customer_rating)', 'avg')
    .addSelect('COUNT(o.customer_rating)', 'count')
    .where('o.company_id = :companyId', { companyId })
    .andWhere('o.customer_rating IS NOT NULL')
    .andWhere("o.customer_rated_at > now() - interval '365 days'")
    .getRawOne<{ avg: string | null; count: string }>();
  const count = Number(row?.count) || 0;
  if (count < RATING_SUMMARY_MIN) return null;
  return { avg: Math.round(Number(row?.avg) * 10) / 10, count };
}
