import { leadStageSql } from './lead-pipeline';
import {
  inboxAiActiveSql,
  inboxGroupSql,
  inboxWaitingSql,
} from './request-inbox';

/**
 * «Bosqichlar» ustunlari. Sonlar bazada, kesilmasdan sanaladi: ilgari eng yangi
 * 300 ta murojaat olinib, shundan sanalardi va 3 000 ta ochiq murojaati bor
 * korxonada ustun soni noto'g'ri chiqardi (2026-12-27).
 */
export const BOARD_COLUMNS = [
  'new',
  'ai',
  'working',
  'later',
  'converted',
  'lost',
] as const;
export type BoardColumnKey = (typeof BOARD_COLUMNS)[number];
/** Ustunda shuncha karta; qolgani soni bilan aytiladi. */
export const BOARD_CARDS = 30;

/**
 * `me` — «Meniki»: o'ziniki va hali HECH KIM olmagan yangilar (ularni istalgan
 * operator oladi, ko'rinmasa hech kim olmaydi). `null` — butun korxona.
 */
const rowsSql = (mine: boolean) => {
  const me = mine
    ? ` AND (r.owner_id = $3::uuid OR (${leadStageSql('r')}) = 'new')`
    : ' AND $3::uuid IS NULL';
  const closedMe = mine
    ? ' AND COALESCE(r.owner_id, r.handled_by_id) = $3::uuid'
    : '';
  return `
  SELECT y.id, y.col, y.grp, y.callback_at, y.at,
         CASE WHEN y.grp = 'waiting' THEN y.waiting_since END AS waiting_since
    FROM (
      SELECT x.*, ${inboxGroupSql('x')} AS grp
        FROM (
          SELECT r.id, (${leadStageSql('r')}) AS col, r.callback_at,
                 r.created_at AS at,
                 ${inboxWaitingSql('r')} AS waiting_since,
                 ${inboxAiActiveSql('r', 'co')} AS ai_active
            FROM customer_order_requests r
            JOIN companies co ON co.id = r.company_id
           WHERE r.company_id = $1 AND r.status = 'pending'${me}
        ) x
    ) y
  UNION ALL
  SELECT r.id, CASE WHEN r.status = 'converted' THEN 'converted' ELSE 'lost' END,
         NULL, NULL, r.updated_at, NULL
    FROM customer_order_requests r
   WHERE r.company_id = $1
     -- «Boshqa masala» savdo emas, nusxa esa asl murojaatda sanaladi.
     AND r.status NOT IN ('pending', 'merged', 'not_order')
     AND r.updated_at >= now() - make_interval(days => $2::int)${closedMe}`;
};

/** Kartalar: kutayotgani va qo'ng'iroq vaqti yaqini tepada, keyin yangisi. */
export const boardCardsSql = (mine: boolean) => `
  SELECT z.id, z.col, z.total, z.waiting_since
    FROM (
      SELECT b.*, COUNT(*) OVER (PARTITION BY b.col) AS total,
             ROW_NUMBER() OVER (
               PARTITION BY b.col
               ORDER BY b.waiting_since ASC NULLS LAST,
                        b.callback_at ASC NULLS LAST, b.at DESC, b.id
             ) AS n
        FROM (${rowsSql(mine)}) b
    ) z
   WHERE z.n <= ${BOARD_CARDS}
   ORDER BY z.n`;

/** Bosh sahifadagi kartalar uchun: faqat sonlar. */
export const boardCountsSql = (mine: boolean) => `
  SELECT b.col, COUNT(*) AS total,
         COUNT(*) FILTER (WHERE b.grp IN ('waiting', 'due')) AS need,
         MIN(b.callback_at) FILTER (WHERE b.callback_at > now()) AS next_call
    FROM (${rowsSql(mine)}) b
   GROUP BY b.col`;

export type BoardCardRow = {
  id: string;
  col: BoardColumnKey;
  total: string | number;
  waiting_since: Date | null;
};
export type BoardCountRow = {
  col: BoardColumnKey;
  total: string | number;
  need: string | number;
  next_call: Date | null;
};

export const boardDays = (days: unknown) =>
  Math.min(Math.max(Math.trunc(Number(days)) || 7, 1), 90);
