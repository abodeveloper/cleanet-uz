import type { EntityManager } from 'typeorm';
import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  TERMINAL_ITEM_STATUSES,
  WorkLogRole,
} from '../../common/enums';
import {
  addDays,
  atMinuteOf,
  workDateOf,
} from '../../common/settings/attendance-rules';
import {
  serviceBaseItemName,
  serviceGroupKey,
} from '../../common/settings/service-catalog';
import { READY_ITEM_STATUSES } from '../../common/utils/order-ready.util';
import {
  loadWorkshopItems,
  WORKSHOP_ITEM_STATUSES,
} from '../../common/utils/workshop-items.query';
import { loadWorkshopPace } from '../../common/utils/workshop-pace.query';
import {
  PACE_MIN_SAMPLES,
  paceWork,
  workMinutesBetween,
  type PaceJob,
  type WorkshopPace,
} from '../../common/utils/workshop-pace.util';
import {
  flowSpansOf,
  flowWeekOf,
  isOnTime,
  lateReasonOf,
  lateRowsOf,
  weekEndOf,
  weekStartOf,
  type DueOrder,
  type FlowSpan,
  type LateItem,
  type LateJob,
  type LateRow,
  type LateStep,
} from './workshop-flow';

/** Solishtirish uchun: tanlangan hafta va undan oldingi uchtasi. */
const ON_TIME_WEEKS = 4;
/** Bir turga odatda ketadigan umumiy vaqt shuncha kunlik tarixdan. */
const TOTAL_DAYS = 60;
/** Sabab aytish uchun ish vaqtlari shuncha kun yozilgan bo'lishi kerak. */
const REASON_DAYS = 14;

/** Buyurtmaning boshqa buyumi kelgan, bunisi esa hali yo'lda yoki qabulda. */
const NOT_ARRIVED = [
  OrderLifecycleStatus.PENDING,
  OrderLifecycleStatus.IN_TRANSIT,
  OrderLifecycleStatus.PENDING_INTAKE,
];

const startOf = (date: string) => atMinuteOf(date, 0);

function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const known = map.get(key(row));
    if (known) known.push(row);
    else map.set(key(row), [row]);
  }
  return map;
}

const jobOf = (role: WorkLogRole): LateJob =>
  role === WorkLogRole.WASHER
    ? 'wash'
    : role === WorkLogRole.PACKAGER
      ? 'pack'
      : 'work';

/** `week` — haftaning istalgan kuni; berilmasa oxirgi TUGAGAN hafta. */
export async function loadWorkshopWeek(
  manager: EntityManager,
  companyId: string,
  week?: string,
  now = new Date(),
) {
  const thisWeek = weekStartOf(workDateOf(now));
  const asked = week ? weekStartOf(week) : addDays(thisWeek, -7);
  const start = asked > thisWeek ? thisWeek : asked;
  const from = startOf(start);
  const end = startOf(addDays(start, 7));
  const to = end < now ? end : now;

  const pace = await loadWorkshopPace(manager, companyId);
  const { calendar } = pace.clock;
  const [spans, due, first] = await Promise.all([
    loadSpans(manager, companyId, from),
    loadDueOrders(
      manager,
      companyId,
      startOf(addDays(start, -7 * (ON_TIME_WEEKS - 1))),
      to,
    ),
    loadFirstDates(manager, companyId),
  ]);

  const dueIn = (monday: string) =>
    due.filter(
      (o) =>
        o.deadline >= startOf(monday) &&
        o.deadline < startOf(addDays(monday, 7)),
    );
  const flow = flowWeekOf(spans, { start, from, to, now }, calendar);
  const late = dueIn(start).filter((o) => !isOnTime(o));
  return {
    week: start,
    to: weekEndOf(start, calendar),
    current: start === thisWeek,
    last: start === addDays(thisWeek, -7),
    prev: first.item && first.item < from ? addDays(start, -7) : null,
    next: start < thisWeek ? addDays(start, 7) : null,
    flow,
    onTime: Array.from({ length: ON_TIME_WEEKS }, (_, i) => {
      const monday = addDays(start, -7 * (ON_TIME_WEEKS - 1 - i));
      const orders = dueIn(monday);
      return {
        week: monday,
        to: weekEndOf(monday, calendar),
        total: orders.length,
        onTime: orders.filter(isOnTime).length,
      };
    }),
    reasons: await loadReasons(manager, companyId, late, {
      first: first.log,
      pace,
      now,
    }),
    refreshedAt: now.toISOString(),
  };
}

/** Birinchi kelgan buyum va ish boshlanishi yozilgan birinchi yozuv. */
async function loadFirstDates(manager: EntityManager, companyId: string) {
  const [row]: { item: Date | null; log: Date | null }[] = await manager.query(
    `SELECT (SELECT MIN(queued_at) FROM order_items WHERE company_id = $1) AS item,
            (SELECT MIN(completed_at) FROM order_item_work_logs
              WHERE company_id = $1 AND started_at IS NOT NULL) AS log`,
    [companyId],
  );
  return row;
}

/**
 * Kelgan va tayyor bo'lgan paytlar ish jurnalidan ham olinadi: qayta yuvishda
 * buyumning o'z ustunlari (`queued_at`, `packaged_at`) qayta yoziladi va o'tgan
 * hafta soni keyin o'zgarib ketardi.
 */
async function loadSpans(
  manager: EntityManager,
  companyId: string,
  from: Date,
): Promise<FlowSpan[]> {
  const rows: {
    id: string;
    status: OrderLifecycleStatus;
    queued_at: Date | null;
    done_at: Date | null;
    removed_at: Date | null;
    came_at: Date;
  }[] = await manager.query(
    `SELECT * FROM (
       SELECT i.id, i.item_status AS status, i.queued_at,
              COALESCE(i.packaged_at, CASE WHEN i.item_status::text = ANY($4)
                THEN COALESCE(o.ready_at, o.completed_at, i.updated_at) END) AS done_at,
              CASE WHEN i.item_status::text = ANY($5)
                THEN COALESCE(i.cancelled_at, i.lost_at, o.cancelled_at, i.updated_at) END AS removed_at,
              COALESCE(o.picked_up_at, i.created_at) AS came_at
         FROM order_items i
         JOIN orders o ON o.id = i.order_id
        WHERE i.company_id = $1 AND o.fulfillment_mode::text = $3
          AND i.item_status::text NOT IN ('pending', 'in_transit')
     ) x
     WHERE (COALESCE(removed_at, done_at) IS NULL OR COALESCE(removed_at, done_at) >= $2)
        OR EXISTS (SELECT 1 FROM order_item_work_logs l
                    WHERE l.company_id = $1 AND l.order_item_id = x.id
                      AND l.completed_at >= $2)`,
    [
      companyId,
      from,
      OrderFulfillmentMode.WORKSHOP,
      READY_ITEM_STATUSES,
      TERMINAL_ITEM_STATUSES,
    ],
  );
  if (!rows.length) return [];
  const logs: { item_id: string; role: WorkLogRole; at: Date }[] =
    await manager.query(
      `SELECT DISTINCT order_item_id AS item_id, role,
              CASE WHEN role = 'washer' THEN COALESCE(ready_at, started_at, completed_at)
                   ELSE completed_at END AS at
         FROM order_item_work_logs
        WHERE company_id = $1 AND order_item_id = ANY($2::uuid[])
          AND role IN ('washer', 'packager')`,
      [companyId, rows.map((r) => r.id)],
    );
  const byItem = groupBy(logs, (l) => l.item_id);
  return rows.flatMap((r) => {
    const own = byItem.get(r.id) ?? [];
    const at = (role: WorkLogRole) =>
      own.filter((l) => l.role === role).map((l) => l.at);
    const arrivals = [
      ...(r.queued_at ? [r.queued_at] : []),
      ...at(WorkLogRole.WASHER),
    ];
    if (!arrivals.length && WORKSHOP_ITEM_STATUSES.includes(r.status)) {
      arrivals.push(r.came_at);
    }
    return flowSpansOf({
      arrivals,
      finishes: [
        ...(r.done_at ? [r.done_at] : []),
        ...at(WorkLogRole.PACKAGER),
      ],
      removedAt: r.removed_at,
    });
  });
}

/**
 * Muddati shu oraliqda KELGAN buyurtmalar. Tayyor bo'lgan kuni bo'yicha emas:
 * hali tugamagan kechikkan buyurtma hech qaysi haftaga tushmay, foiz yaxshi
 * ko'rinardi. Muddat — birinchi va'da (biznes hisoboti bilan bir xil).
 * Hech bir buyumi tsexga yetib kelmagani kirmaydi: u olib kelishning ishi.
 */
async function loadDueOrders(
  manager: EntityManager,
  companyId: string,
  from: Date,
  to: Date,
): Promise<DueOrder[]> {
  const rows: {
    id: string;
    order_number: string;
    customer: string | null;
    deadline: Date;
    ready_at: Date | null;
  }[] = await manager.query(
    `SELECT o.id, o.order_number, c.full_name AS customer,
            COALESCE(o.original_promised_at, o.promised_at) AS deadline,
            COALESCE(o.ready_at, o.completed_at) AS ready_at
       FROM orders o
       LEFT JOIN customers c ON c.id = o.customer_id
      WHERE o.company_id = $1 AND o.fulfillment_mode::text = $4
        AND o.status::text <> $5
        AND COALESCE(o.original_promised_at, o.promised_at) >= $2
        AND COALESCE(o.original_promised_at, o.promised_at) < $3
        AND EXISTS (SELECT 1 FROM order_items i
                     WHERE i.order_id = o.id AND i.item_status::text <> ALL($6)
                       AND i.item_status::text NOT IN ('pending', 'in_transit'))`,
    [
      companyId,
      from,
      to,
      OrderFulfillmentMode.WORKSHOP,
      OrderLifecycleStatus.CANCELLED,
      TERMINAL_ITEM_STATUSES,
    ],
  );
  return rows.map((r) => ({
    orderId: r.id,
    orderNumber: String(r.order_number),
    customerName: r.customer ?? '—',
    deadline: r.deadline,
    readyAt: r.ready_at,
  }));
}

export type LateReasons =
  /** Ish vaqtlari hali kam yozilgan: `from` dan boshlab ko'rinadi. */
  | { ready: false; since: string | null; from: string | null }
  | { ready: true; rows: LateRow[] };

type LateItemRow = {
  id: string;
  order_id: string;
  short_id: string;
  status: OrderLifecycleStatus;
  queued_at: Date | null;
  name: string;
  item_name: string | null;
};
type LateLogRow = {
  item_id: string;
  role: WorkLogRole;
  work_name: string | null;
  ready_at: Date | null;
  started_at: Date | null;
  completed_at: Date;
  returned_at: Date | null;
};

async function loadReasons(
  manager: EntityManager,
  companyId: string,
  late: DueOrder[],
  ctx: { first: Date | null; pace: WorkshopPace; now: Date },
): Promise<LateReasons> {
  const { first, pace, now } = ctx;
  const since = first ? workDateOf(first) : null;
  const visible = since ? addDays(since, REASON_DAYS) : null;
  if (!visible || workDateOf(now) < visible) {
    return { ready: false, since, from: visible };
  }
  if (!late.length) return { ready: true, rows: [] };

  const ids = late.map((o) => o.orderId);
  const [items, logs, totals, open] = await Promise.all([
    manager.query<LateItemRow[]>(
      `SELECT i.id, i.order_id, i.short_id, i.item_status AS status, i.queued_at,
              s.name, s.item_name
         FROM order_items i JOIN services s ON s.id = i.service_id
        WHERE i.company_id = $1 AND i.order_id = ANY($2::uuid[])
          AND i.item_status::text <> ALL($3)`,
      [companyId, ids, TERMINAL_ITEM_STATUSES],
    ),
    manager.query<LateLogRow[]>(
      `SELECT l.order_item_id AS item_id, l.role, l.work_name, l.ready_at,
              l.started_at, l.completed_at, l.returned_at
         FROM order_item_work_logs l
         JOIN order_items i ON i.id = l.order_item_id
        WHERE l.company_id = $1 AND i.order_id = ANY($2::uuid[])
          AND l.role IN ('washer', 'packager', 'extra')`,
      [companyId, ids],
    ),
    loadUsualTotals(manager, companyId, now),
    // Tugamagan buyurtmada kutish hali jurnalda yo'q — jonli holatdan.
    late.some((o) => !o.readyAt)
      ? loadWorkshopItems(manager, companyId, now.getTime()).then(
          (d) => d.items,
        )
      : [],
  ]);
  const logsOf = groupBy(logs, (l) => l.item_id);
  const openOf = new Map(open.map((e) => [e.item.id, e]));

  return {
    ready: true,
    rows: lateRowsOf(
      late.map((order) => {
        const own = items.filter((i) => i.order_id === order.orderId);
        const steps = own.flatMap((item): LateStep[] => {
          const kind = serviceGroupKey({
            name: item.name,
            itemName: item.item_name,
          });
          const done = (logsOf.get(item.id) ?? []).flatMap((l): LateStep[] => {
            if (!l.started_at) return [];
            const job = jobOf(l.role);
            const paceJob: PaceJob =
              job === 'work' ? paceWork(l.work_name ?? '') : job;
            const step = (
              stage: LateStep['stage'],
              from: Date,
              until: Date,
            ): LateStep => ({
              itemId: item.id,
              job,
              workName: l.work_name,
              stage,
              from,
              worked: workMinutesBetween(pace.clock, from, until),
              minutes: (+until - +from) / 60_000,
              usual: pace.usual(kind, paceJob, stage),
            });
            return [
              ...(l.ready_at
                ? [step('waiting', l.ready_at, l.started_at)]
                : []),
              step('active', l.started_at, l.completed_at),
            ];
          });
          const live = openOf.get(item.id);
          const delay = live?.delay;
          if (delay && (delay.job !== 'dry' || delay.late)) {
            const extra = delay.job.startsWith('work:');
            done.push({
              itemId: item.id,
              job: extra ? 'work' : (delay.job as LateJob),
              workName: extra ? (live.work?.name ?? null) : null,
              stage: delay.stage,
              from: delay.since,
              worked: workMinutesBetween(pace.clock, delay.since, now),
              minutes: delay.minutes,
              usual: delay.usual,
            });
          }
          return done;
        });
        const facts = own.map((item): LateItem => {
          const service = { name: item.name, itemName: item.item_name };
          const ownLogs = logsOf.get(item.id) ?? [];
          const came = [
            item.queued_at,
            ...ownLogs
              .filter((l) => l.role === WorkLogRole.WASHER)
              .map((l) => l.ready_at ?? l.started_at ?? l.completed_at),
          ].filter((d): d is Date => Boolean(d));
          return {
            itemId: item.id,
            shortId: item.short_id,
            kindName: serviceBaseItemName(service),
            arrivedAt: came.length
              ? new Date(Math.min(...came.map(Number)))
              : // Hali kelmagan: muddat o'tganda tsexda yo'q edi.
                NOT_ARRIVED.includes(item.status)
                ? now
                : null,
            returned: ownLogs.some(
              (l) => l.returned_at && l.returned_at < (order.readyAt ?? now),
            ),
            usualTotal: totals.get(serviceGroupKey(service)) ?? null,
          };
        });
        return { order, reason: lateReasonOf(order, facts, steps) };
      }),
      now,
    ),
  };
}

/**
 * Turga kelganidan tayyor bo'lguncha odatda qancha ketadi. Oddiy soat bo'yicha —
 * muddat ham kalendar kuni bilan beriladi. Qayta yuvilgani kirmaydi.
 */
async function loadUsualTotals(
  manager: EntityManager,
  companyId: string,
  now: Date,
): Promise<Map<string, number>> {
  const rows: { name: string; item_name: string | null; minutes: string }[] =
    await manager.query(
      `SELECT s.name, s.item_name,
              EXTRACT(EPOCH FROM (i.packaged_at - i.queued_at)) / 60 AS minutes
         FROM order_items i JOIN services s ON s.id = i.service_id
        WHERE i.company_id = $1 AND NOT i.is_rewash
          AND i.packaged_at >= $2 AND i.queued_at < i.packaged_at
        ORDER BY i.packaged_at DESC LIMIT 6000`,
      [companyId, startOf(addDays(workDateOf(now), -TOTAL_DAYS))],
    );
  const byKind = groupBy(rows, (r) =>
    serviceGroupKey({ name: r.name, itemName: r.item_name }),
  );
  return new Map(
    [...byKind].flatMap(([kind, list]): [string, number][] => {
      if (list.length < PACE_MIN_SAMPLES) return [];
      const s = list.map((r) => Number(r.minutes)).sort((a, b) => a - b);
      return [[kind, Math.round(s[s.length >> 1])]];
    }),
  );
}
