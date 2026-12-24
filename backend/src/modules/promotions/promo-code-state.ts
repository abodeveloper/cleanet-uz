import type { Promotion } from '../../entities/promotion.entity';
import { promoCodeInText, promotionStatus } from './promotion-rules';

type Db = { query: (sql: string, params?: unknown[]) => Promise<unknown> };
type CodeRow = {
  code: string;
  is_active: boolean;
  starts_at: Date | null;
  ends_at: Date | null;
  total_limit: number | null;
  used: number;
};

/**
 * Matndagi kod TO'XTAGAN aksiyaniki bo'lsa — `true` (tugagan, to'xtatilgan
 * yoki limiti tugagan). E'lon shundan biladi: ishlamaydigan kodni va'da qilib
 * turmasin (2026-12-24). Boshlanmagan aksiya to'xtagan EMAS — e'lon uni
 * oldindan aytishi mumkin. Matnda ishlaydigan boshqa kod ham bo'lsa — `false`.
 *
 * O'QISH paytida hisoblanadi, e'longa yozilmaydi: aksiya davom ettirilsa
 * e'loni ham o'zi qaytadi. Ishlatilganlar soni — `PromotionsService.usage`
 * bilan bir qoida.
 */
export async function stoppedPromoCheck(
  db: Db,
  companyId: string,
  now: Date = new Date(),
): Promise<(text: string) => boolean> {
  const rows = (await db.query(
    `SELECT p.code, p.is_active, p.starts_at, p.ends_at, p.total_limit,
            CASE WHEN p.total_limit IS NULL THEN 0 ELSE (
              SELECT COUNT(*) FROM order_promotions op JOIN orders o ON o.id = op.order_id
               WHERE op.promotion_id = p.id AND op.company_id = p.company_id
                 AND op.removed_at IS NULL AND op.split_from_order_id IS NULL
                 AND o.status <> 'cancelled'
                 AND NOT (o.status = 'completed' AND NOT op.wins)) END::int AS used
       FROM promotions p
      WHERE p.company_id = $1 AND p.code IS NOT NULL`,
    [companyId],
  )) as CodeRow[];
  const stopped: string[] = [];
  const working: string[] = [];
  for (const r of rows) {
    const p: Pick<Promotion, 'isActive' | 'startsAt' | 'endsAt' | 'totalLimit'> = {
      isActive: r.is_active,
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      totalLimit: r.total_limit,
    };
    const s = promotionStatus(p, r.used, now);
    (s === 'active' || s === 'scheduled' ? working : stopped).push(r.code);
  }
  return (text) =>
    promoCodeInText(text, stopped) !== null && promoCodeInText(text, working) === null;
}
