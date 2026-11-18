/**
 * Odamning BOSQICHI — buyurtmalardan hisoblanadi, ustunda saqlanmaydi
 * (2026-11-19, rahbar bilan kelishilgan; HubSpot «lifecycle stage» naqshi).
 *
 * Qiziqqan odam ham bazada saqlanadi (qo'ng'iroq qildi, botga yozdi), lekin
 * u MIJOZ emas: «Yangi mijozlar» ko'rsatkichi va mijozlar soni faqat
 * buyurtma bergan odamni sanaydi — aks holda har javobsiz qo'ng'iroq raqamni
 * shishirardi.
 *
 * - `lead` (Qiziqqan) — bekor qilinmagan buyurtmasi yo'q;
 * - `customer` (Mijoz) — buyurtma bergan, yakunlangani 3 tadan kam;
 * - `regular` (Doimiy) — 3+ yakunlangan buyurtma (`RHYTHM_MIN_ORDERS` bilan
 *   bir chegara — «doimiy mijoz» tahlilda ham shunday);
 * - `lapsed` (Yo'qotilgan) — doimiy, lekin O'Z RITMIDA qaytmadi
 *   (`lapsedByRhythm`, «Tahlil» bilan bitta qoida; qotirilgan kun EMAS).
 */
export const CUSTOMER_STAGES = [
  'lead',
  'customer',
  'regular',
  'lapsed',
] as const;
export type CustomerStage = (typeof CUSTOMER_STAGES)[number];

/** «Doimiy» chegarasi — `RHYTHM_MIN_ORDERS` bilan bir xil (guard). */
export const REGULAR_MIN_COMPLETED = 3;

/**
 * Har odamning BIRINCHI buyurtmasi (bekor qilinganlar hisobga olinmaydi).
 * `$1` — korxona. «Yangi mijoz» = birinchi buyurtmasi shu davrda bo'lgan
 * odam; hisobot va «Tahlil» SHU so'rovdan sanaydi.
 */
export const FIRST_ORDER_SQL = `SELECT o.customer_id, MIN(o.created_at) AS first_at
     FROM orders o
    WHERE o.company_id = $1 AND o.status <> 'cancelled' AND o.customer_id IS NOT NULL
    GROUP BY o.customer_id`;

/** Odamning bekor qilinmagan buyurtmasi bor (u — mijoz). `alias` — customers. */
export function hasOrderSql(alias: string): string {
  return `EXISTS (SELECT 1 FROM orders so WHERE so.customer_id = ${alias}.id
      AND so.company_id = ${alias}.company_id AND so.status <> 'cancelled')`;
}

/** Yakunlangan buyurtmalar soni (doimiylik). `alias` — customers. */
export function completedCountSql(alias: string): string {
  return `(SELECT COUNT(*) FROM orders sc WHERE sc.customer_id = ${alias}.id
      AND sc.company_id = ${alias}.company_id AND sc.status = 'completed')`;
}
