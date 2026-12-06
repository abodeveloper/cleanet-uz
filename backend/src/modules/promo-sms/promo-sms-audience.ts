import { completedCountSql, hasOrderSql, REGULAR_MIN_COMPLETED } from '../../common/utils/customer-stage.util';

/**
 * SMS xabarnoma — KIMGA. Har doim faqat aksiya SMS'iga ROZI odamlar
 * (`promoSmsRecipientSql`), shu tanlov ularni yana toraytiradi:
 *  - `all` — hamma rozilar;
 *  - `customers` — buyurtma berganlar; `prospects` — hali bermaganlar;
 *  - `inactive` — oxirgi buyurtmasidan `days` kun o'tganlar (buyurtmasi bor);
 *  - `regular` — doimiy (3+ yakunlangan), mijozlar bosqichi bilan bir chegara;
 *  - `lapsed` — o'z ritmida qaytmagan («Mijozlar → Yo'qotilgan» bilan BITTA
 *    qoida, `lapsedForStage`; ro'yxat TS'da hisoblanadi va id bo'lib keladi).
 */
export const PROMO_AUDIENCE_KINDS = ['all', 'customers', 'prospects', 'inactive', 'regular', 'lapsed'] as const;
export type PromoAudienceKind = (typeof PROMO_AUDIENCE_KINDS)[number];
/**
 * `exclude` — rahbar ro'yxatdan qo'lda chiqargan mijozlar (owner 2026-12-06:
 * «hamma rozilarga, lekin qaysinidir chiqarib tashlashim kerak»). Har qanday
 * tanlov bilan ishlaydi; son, narx, ro'yxat va yuborish bitta shartdan.
 */
export type PromoAudience = { kind: PromoAudienceKind; days?: number; exclude?: string[] };

/** URL'da keladi (`GET audience?exclude=`) — 100 ta UUID ≈ 3,7 KB. */
export const PROMO_EXCLUDE_MAX = 100;

export const PROMO_INACTIVE_DAYS_MIN = 7;
export const PROMO_INACTIVE_DAYS_MAX = 730;
export const PROMO_INACTIVE_DAYS_DEFAULT = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function sanitizePromoAudience(raw: unknown): PromoAudience {
  const o = (raw && typeof raw === 'object' ? raw : {}) as { kind?: unknown; days?: unknown; exclude?: unknown };
  const kind = (PROMO_AUDIENCE_KINDS as readonly string[]).includes(String(o.kind))
    ? (o.kind as PromoAudienceKind)
    : 'all';
  const list = Array.isArray(o.exclude) ? o.exclude : typeof o.exclude === 'string' ? o.exclude.split(',') : [];
  const exclude = [...new Set(list.map((v) => String(v).trim().toLowerCase()).filter((v) => UUID.test(v)))].slice(
    0,
    PROMO_EXCLUDE_MAX,
  );
  const extra = exclude.length ? { exclude } : {};
  if (kind !== 'inactive') return { kind, ...extra };
  const n = Math.round(Number(o.days));
  const days = Number.isFinite(n)
    ? Math.min(PROMO_INACTIVE_DAYS_MAX, Math.max(PROMO_INACTIVE_DAYS_MIN, n))
    : PROMO_INACTIVE_DAYS_DEFAULT;
  return { kind, days, ...extra };
}

/**
 * Tanlov sharti (`alias` — customers). `lapsedIds` faqat `lapsed` uchun —
 * id'lar tekshirilib SQL ichiga yoziladi (parametr pozitsiyasi chaqiruvchida).
 */
export function promoAudienceSql(a: PromoAudience, alias: string, lapsedIds: string[] = []): string {
  const kind = promoKindSql(a, alias, lapsedIds);
  // Id'lar `sanitizePromoAudience` da UUID ekani tekshirilgan, shu yerda ham.
  const ex = (a.exclude ?? []).filter((id) => UUID.test(id));
  return ex.length ? `(${kind}) AND ${alias}.id NOT IN (${ex.map((id) => `'${id}'`).join(',')})` : kind;
}

function promoKindSql(a: PromoAudience, alias: string, lapsedIds: string[]): string {
  switch (a.kind) {
    case 'customers':
      return hasOrderSql(alias);
    case 'prospects':
      return `NOT ${hasOrderSql(alias)}`;
    case 'inactive':
      return `${hasOrderSql(alias)} AND (SELECT MAX(lo.created_at) FROM orders lo
          WHERE lo.customer_id = ${alias}.id AND lo.company_id = ${alias}.company_id
            AND lo.status <> 'cancelled') < now() - interval '${sanitizePromoAudience(a).days} days'`;
    case 'regular':
      return `${completedCountSql(alias)} >= ${REGULAR_MIN_COMPLETED}`;
    case 'lapsed': {
      const ids = lapsedIds.filter((id) => UUID.test(id));
      return ids.length ? `${alias}.id IN (${ids.map((id) => `'${id}'`).join(',')})` : 'FALSE';
    }
    default:
      return 'TRUE';
  }
}
