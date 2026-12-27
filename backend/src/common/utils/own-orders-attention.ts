import type { EntityManager } from 'typeorm';
import { businessDayStartUtc } from './business-time.util';
import { windowDeadlineSqlFor } from './time-window.util';

/**
 * «Siz ochgan buyurtmalar» — operator ochgan buyurtmalardan e'tibor
 * kerak bo'lganlari (egasi, 2026-12-27). Ilgari bosh sahifa «Hamma mijozga javob
 * berilgan» derdi, shu paytda uning 7 ta buyurtmasi kechikib turardi.
 *
 * Bir buyurtma bir marta, eng og'ir sababi bilan (ro'yxat tartibi ham shu).
 * Kechikish — KUN bo'yicha, ro'yxat filtri va kunlik eslatma bilan bitta qoida
 * (`effectiveDeadlineSql`, `promiseDeadlineReminders`).
 */
export const OWN_ORDER_KINDS = [
  /** Tayyor bo'lish muddati o'tgan. */
  'late',
  /** Kelishilgan yetkazish vaqti o'tgan. */
  'delivery',
  /** Kelishilgan olib ketish vaqti o'tgan. */
  'pickup',
  /** Joyida yuvish: tashrif vaqti o'tgan. */
  'visit',
  /** Ochiq shikoyat (past baho ham shikoyat ochadi). */
  'complaint',
  /** Qadoqlangan, yetkazish vaqti kelishilmagan. */
  'unscheduled',
] as const;
export type OwnOrderKind = (typeof OWN_ORDER_KINDS)[number];

export type OwnOrderRow = {
  id: string;
  orderNumber: number;
  kind: OwnOrderKind;
  status: string;
  /** Qaysi vaqt o'tgan (shikoyat va kelishilmaganda — yo'q). */
  dueAt: string | null;
  customerName: string | null;
  customerPhone: string | null;
  rating: number | null;
  reason: string | null;
  /** Ochiq shikoyati bor: kechikkan buyurtma shikoyat kartasida ham chiqsin. */
  complaint: boolean;
  unscheduled: boolean;
};

/** Kartalar shu ro'yxatni saralaydi: eng og'iri oldinda, dumi ham kelsin. */
const LIMIT = 300;
const DRIVER = (leg: 'pickup' | 'delivery') =>
  `(o.${leg}_mode IS NULL OR o.${leg}_mode = 'driver')`;

/** `$1` — korxona, `$2` — bugunning boshi. */
const attentionSql = (operatorFilter: string) => `
  SELECT x.* FROM (
    SELECT o.id, o.order_number, o.status, o.operator_id, o.customer_id,
           o.customer_rating, qc.id IS NOT NULL AS open_complaint, qc.reason,
           CASE
             WHEN o.fulfillment_mode = 'workshop' AND o.ready_at IS NULL
                  AND o.promised_at < $2 THEN 'late'
             WHEN o.fulfillment_mode = 'workshop' AND o.status = 'ready_for_delivery'
                  AND ${DRIVER('delivery')}
                  AND ${windowDeadlineSqlFor('o', 'delivery')} < $2 THEN 'delivery'
             WHEN o.fulfillment_mode = 'workshop' AND o.status = 'pending'
                  AND ${DRIVER('pickup')}
                  AND ${windowDeadlineSqlFor('o', 'pickup')} < $2 THEN 'pickup'
             WHEN o.fulfillment_mode = 'on_site' AND o.picked_up_at IS NULL
                  AND o.promised_at < $2 THEN 'visit'
           END AS late_kind,
           CASE
             WHEN o.fulfillment_mode = 'workshop' AND o.status = 'packaged'
                  AND ${DRIVER('delivery')} THEN true
             ELSE false
           END AS unscheduled,
           o.promised_at,
           ${windowDeadlineSqlFor('o', 'delivery')} AS delivery_due,
           ${windowDeadlineSqlFor('o', 'pickup')} AS pickup_due
      FROM orders o
      LEFT JOIN quality_complaints qc ON qc.order_id = o.id AND qc.status = 'open'
     WHERE o.company_id = $1 AND ${operatorFilter}
       AND (o.status NOT IN ('completed', 'cancelled') OR qc.id IS NOT NULL)
  ) x
  WHERE x.late_kind IS NOT NULL OR x.open_complaint OR x.unscheduled`;

const DONE = new Set(['completed', 'cancelled']);

type Raw = {
  id: string;
  order_number: string | number;
  status: string;
  late_kind: 'late' | 'delivery' | 'pickup' | 'visit' | null;
  open_complaint: boolean;
  unscheduled: boolean;
  promised_at: Date | null;
  delivery_due: Date | null;
  pickup_due: Date | null;
  customer_rating: number | null;
  reason: string | null;
  full_name: string | null;
  phone_number: string | null;
  total: string | number;
};

export async function ownOrdersAttention(
  manager: EntityManager,
  input: { companyId: string; operatorId: string; now: Date; limit?: number },
): Promise<{ total: number; items: OwnOrderRow[] }> {
  const rows: Raw[] = await manager.query(
    `SELECT a.*, COUNT(*) OVER () AS total,
            CASE WHEN c.name_unknown THEN NULL ELSE c.full_name END AS full_name,
            c.phone_number
       FROM (${attentionSql('o.operator_id = $3')}) a
       LEFT JOIN customers c ON c.id = a.customer_id
      ORDER BY CASE WHEN a.status IN ('completed', 'cancelled') OR a.late_kind IS NULL
                    THEN (CASE WHEN a.open_complaint THEN 4 ELSE 5 END)
                    ELSE array_position(ARRAY['late','delivery','pickup','visit'], a.late_kind) - 1
               END,
               CASE a.late_kind WHEN 'delivery' THEN a.delivery_due
                                WHEN 'pickup' THEN a.pickup_due
                                ELSE a.promised_at END ASC NULLS LAST,
               a.order_number ASC
      LIMIT $4`,
    [
      input.companyId,
      businessDayStartUtc(input.now),
      input.operatorId,
      input.limit ?? LIMIT,
    ],
  );
  return {
    total: rows.length ? Number(rows[0].total) : 0,
    items: rows.map((r) => {
      const late = DONE.has(r.status) ? null : r.late_kind;
      const kind: OwnOrderKind =
        late ?? (r.open_complaint ? 'complaint' : 'unscheduled');
      const due =
        kind === 'late' || kind === 'visit'
          ? r.promised_at
          : kind === 'delivery'
            ? r.delivery_due
            : kind === 'pickup'
              ? r.pickup_due
              : null;
      return {
        id: r.id,
        orderNumber: Number(r.order_number),
        kind,
        status: r.status,
        dueAt: due ? new Date(due).toISOString() : null,
        customerName: r.full_name,
        customerPhone: r.phone_number,
        rating: r.open_complaint ? r.customer_rating : null,
        reason: r.open_complaint ? r.reason : null,
        complaint: r.open_complaint,
        unscheduled: r.unscheduled,
      };
    }),
  };
}

export type OwnOrderCounts = {
  /** Yopilmaganlari (ro'yxatdagi «Jarayonda» bilan bir xil). */
  open: number;
  late: number;
  /** Tayyor, yetkazish vaqti kelishilmagan. */
  unscheduled: number;
  complaint: number;
};

/**
 * Bosh sahifadagi kartalar. Kechikkan va shikoyatli buyurtma ikkala kartada
 * ham sanaladi; ro'yxatda bir marta turadi, karta bosilganda ikkalasida ham
 * chiqadi (`complaint`, `unscheduled` belgilari).
 */
export async function ownOrderCounts(
  manager: EntityManager,
  input: { companyId: string; operatorId: string; now: Date },
): Promise<OwnOrderCounts> {
  const [row]: Record<string, string | number>[] = await manager.query(
    `SELECT c.open, a.late, a.unscheduled, a.complaint
       FROM (SELECT COUNT(*) AS open
               FROM orders
              WHERE company_id = $1 AND operator_id = $3
                AND status NOT IN ('completed', 'cancelled')) c,
            (SELECT COUNT(*) FILTER (WHERE x.late_kind IS NOT NULL
                       AND x.status NOT IN ('completed', 'cancelled')) AS late,
                    COUNT(*) FILTER (WHERE x.unscheduled) AS unscheduled,
                    COUNT(*) FILTER (WHERE x.open_complaint) AS complaint
               FROM (${attentionSql('o.operator_id = $3')}) x) a`,
    [input.companyId, businessDayStartUtc(input.now), input.operatorId],
  );
  return {
    open: Number(row.open),
    late: Number(row.late),
    unscheduled: Number(row.unscheduled),
    complaint: Number(row.complaint),
  };
}

/** Ertalabki xulosa uchun: har operatorda nechta (bitta so'rovda). */
export async function ownOrdersAttentionCounts(
  manager: EntityManager,
  companyId: string,
  now: Date,
): Promise<Map<string, number>> {
  const rows: { operator_id: string; n: string | number }[] =
    await manager.query(
      `SELECT a.operator_id, COUNT(*) AS n
         FROM (${attentionSql('o.operator_id IS NOT NULL')}) a
        GROUP BY a.operator_id`,
      [companyId, businessDayStartUtc(now)],
    );
  return new Map(rows.map((r) => [r.operator_id, Number(r.n)]));
}
