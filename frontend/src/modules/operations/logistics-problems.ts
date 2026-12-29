import type {
  LogisticsAttentionItem,
  LogisticsAttentionKind,
  LogisticsDriver,
  LogisticsFailedVisit,
  LogisticsOpener,
  LogisticsOrderCard,
  LogisticsProblemHolder,
  LogisticsReport,
} from './api/operations.api';
import { canHandOff, driverRoute, rankDrivers } from './logistics-board';
import { findOrder } from './logistics-desk';

/**
 * «Haydovchilar» sahifasi, «Hal qilish kerak» bo'limi (egasi tanlagan A
 * variant, 2026-12-28): bir turdagi muammolar bitta guruhda, har birida uni
 * YOPADIGAN tugma. Bu yerda faqat qaror: nima muammo, qaysi tartibda va
 * qaysi tugma server qabul qiladigan holatda ekani.
 */
export type ProblemKind = LogisticsAttentionKind | 'visit_failed';

export type ProblemAction =
  /** Mijoz bilan yangi vaqt kelishish. */
  | 'newTime'
  /** Haydovchisi yo'q ishga haydovchi berish. */
  | 'assign'
  /** Haydovchini almashtirish. */
  | 'reassign'
  /** Haydovchining hamma ishini boshqasiga. */
  | 'handOff'
  /** Buzilgan mashinadagi va oldindagi ishni boshqasiga. */
  | 'rescue'
  /** Beradigan odam yo'q: hamma mijozga yangi vaqt. */
  | 'manyNewTimes'
  /** Xavfli mashina: yurmasin / sekin tsexga qaytsin. */
  | 'stopVehicle'
  | 'returnVehicle'
  | 'reject'
  | 'setPin'
  /** Tsexning qabul sahifasi. */
  | 'intake'
  /** Haydovchi paneli. */
  | 'openDriver'
  | 'openOrder'
  /** Mijoz voz kechdi — bekor qilish buyurtma sahifasida. */
  | 'declined';

export type DeskProblem = {
  key: string;
  kind: ProblemKind;
  severity: 'bad' | 'warn';
  order: LogisticsOrderCard | null;
  driver: LogisticsDriver | null;
  item: LogisticsAttentionItem | null;
  failed: LogisticsFailedVisit | null;
  holder: LogisticsProblemHolder | null;
  opener: LogisticsOpener;
  /** Muammoni yopadigan asosiy tugma; ofis yopa olmaydigan turda yo'q. */
  primary: ProblemAction | null;
  secondary: ProblemAction | null;
  menu: ProblemAction[];
};

export type ProblemGroup = { kind: ProblemKind; problems: DeskProblem[] };

/** Shundan kam bo'lsa guruh kerak emas — hammasi birdan ochiq turadi. */
export const FLAT_PROBLEMS_MAX = 5;

/** Mijoz kutib qolgani tepada, axborot xarakteridagisi pastda. */
const GROUP_ORDER: ProblemKind[] = [
  // Odam yo'lda turib javob kutyapti.
  'vehicle_unsafe',
  'vehicle_broken',
  'vehicle_rescue',
  'visit_failed',
  'return_request',
  'unassigned_overdue',
  'driver_overdue',
  'stuck_en_route',
  'stuck_in_van',
  'stuck_handover',
  'absent_holds',
  'pause_overrun',
  'signal_lost',
  'pickup_imbalance',
  'missing_coords',
];

/**
 * Ofis yangi vaqt bera oladigan qadam — server ham shularni qabul qiladi.
 * Olib kelishda gilam mashinada bo'lsa mijoz oldidagi ish tugagan.
 */
export function canGiveNewTime(o: Pick<LogisticsOrderCard, 'phase' | 'step'>): boolean {
  if (o.step === 'handed_over' || o.step === 'returning') return false;
  return !(o.phase === 'pickup' && o.step === 'in_van');
}

/** Haydovchidan boshqasiga o'tadigan va mashinada qoladigan ishlar. */
export function handOffSplit(d: LogisticsDriver): {
  moving: LogisticsOrderCard[];
  staying: LogisticsOrderCard[];
} {
  const route = driverRoute(d);
  return {
    moving: route.filter(canHandOff),
    staying: route.filter((o) => !canHandOff(o)),
  };
}

/**
 * Buzilgan mashina haydovchisining bugungi ishi: `cargo` — gilam mashinada,
 * borib olish kerak; `ahead` — tayinlash almashsa bo'ldi. Server
 * `breakdownWork` bilan bir ma'no.
 */
export function breakdownSplit(d: LogisticsDriver): {
  cargo: LogisticsOrderCard[];
  ahead: LogisticsOrderCard[];
} {
  const today = driverRoute(d).filter((o) => o.urgency !== 'upcoming');
  return {
    cargo: today.filter(
      (o) => o.step === 'in_van' || (o.phase === 'delivery' && o.step === 'en_route'),
    ),
    ahead: today.filter(canHandOff),
  };
}

/** Hozir borib gilamni ola oladigan odam bormi — kichik korxonada yo'q bo'lishi mumkin. */
export function hasRescuer(driverId: string | undefined, drivers: LogisticsDriver[]): boolean {
  return drivers.some(
    (d) => d.workerId !== driverId && d.presence === 'working' && !d.broken,
  );
}

function actionsOf(  kind: ProblemKind,
  item: LogisticsAttentionItem | null,
  order: LogisticsOrderCard | null,
  driver: LogisticsDriver | null,
  drivers: LogisticsDriver[] = [],
): Pick<DeskProblem, 'primary' | 'secondary' | 'menu'> {
  const open: ProblemAction[] = item?.orderId ? ['openOrder'] : [];
  const newTime = order && canGiveNewTime(order) ? ('newTime' as const) : null;
  const move: ProblemAction[] = order && canHandOff(order) ? ['reassign'] : [];
  const panel: ProblemAction[] = driver ? ['openDriver'] : [];
  const handOff = driver && handOffSplit(driver).moving.length > 0 ? ('handOff' as const) : null;

  switch (kind) {
    case 'vehicle_broken': {
      const [first, second] = hasRescuer(item?.brokenDriverId, drivers)
        ? (['rescue', 'manyNewTimes'] as const)
        : (['manyNewTimes', 'rescue'] as const);
      return { primary: first, secondary: null, menu: [second, ...panel] };
    }
    case 'vehicle_rescue':
      return { primary: null, secondary: null, menu: ['rescue', ...panel] };
    case 'vehicle_unsafe':
      return { primary: 'stopVehicle', secondary: 'returnVehicle', menu: panel };
    case 'visit_failed':
      return { primary: 'newTime', secondary: null, menu: ['assign', 'declined'] };
    case 'unassigned_overdue':
      return { primary: 'assign', secondary: newTime, menu: open };
    case 'return_request':
      return { primary: 'reassign', secondary: 'reject', menu: open };
    case 'driver_overdue':
    case 'stuck_en_route':
      return { primary: newTime, secondary: null, menu: [...move, ...panel, ...open] };
    case 'stuck_in_van':
      // Tunab qolgan gilamga yangi vaqt muammoni yopmaydi: u baribir mashinada.
      return {
        primary: item?.overnight ? null : newTime,
        secondary: null,
        menu: [...panel, ...open],
      };
    case 'stuck_handover':
      return { primary: 'intake', secondary: null, menu: [...panel, ...open] };
    case 'absent_holds':
      return { primary: handOff, secondary: null, menu: panel };
    case 'pause_overrun':
      // Tushlikdan kechikkan odamdan hamma ishni olish asosiy tugma emas.
      return { primary: null, secondary: null, menu: [...(handOff ? [handOff] : []), ...panel] };
    case 'pickup_imbalance':
      return { primary: driver ? 'openDriver' : null, secondary: null, menu: [] };
    case 'missing_coords':
      return { primary: 'setPin', secondary: null, menu: open };
    case 'signal_lost':
      return { primary: null, secondary: null, menu: panel };
  }
}

/**
 * Bitta buyurtma — bitta qator. Bir buyurtmaga bir nechta tekshiruv tushishi
 * mumkin; qaror kutayotgani, keyin jiddiyrog'i qoladi. Xaritada nuqta yo'qligi
 * har doim oxirgi: kechikkan ish «nuqtani belgilang» bo'lib ko'rinmasin.
 */
function onePerOrder(items: LogisticsAttentionItem[]): LogisticsAttentionItem[] {
  const rank = (i: LogisticsAttentionItem) =>
    i.kind === 'return_request' ? 3 : i.kind === 'missing_coords' ? 0 : i.severity === 'bad' ? 2 : 1;
  const best = new Map<string, LogisticsAttentionItem>();
  for (const i of items) {
    if (!i.orderId) continue;
    const cur = best.get(i.orderId);
    if (!cur || rank(i) > rank(cur)) best.set(i.orderId, i);
  }
  return items.filter((i) => !i.orderId || best.get(i.orderId) === i);
}

type Board = Pick<LogisticsReport, 'attention' | 'drivers' | 'unassigned' | 'failedVisits'>;

export function deskProblems(report: Board): DeskProblem[] {
  const drivers = new Map(report.drivers.map((d) => [d.workerId, d]));
  const failed = (report.failedVisits ?? []).map(
    (f): DeskProblem => ({
      key: `visit_failed:${f.order.id}`,
      kind: 'visit_failed',
      severity: 'bad',
      order: f.order,
      driver: null,
      item: null,
      failed: f,
      holder: f.holder ?? null,
      opener: f.opener ?? null,
      ...actionsOf('visit_failed', null, f.order, null),
    }),
  );
  const rest = onePerOrder(report.attention).map((item): DeskProblem => {
    const order = findOrder(report, item.orderId);
    const driver = item.driverId ? (drivers.get(item.driverId) ?? null) : null;
    return {
      key: `${item.kind}:${item.orderId ?? item.faultId ?? ''}${item.orderId ? '' : `:${item.driverId ?? ''}`}`,
      kind: item.kind,
      severity: item.severity,
      order,
      driver,
      item,
      failed: null,
      holder: item.holder ?? null,
      opener: item.opener ?? null,
      ...actionsOf(item.kind, item, order, driver, report.drivers),
    };
  });
  return [...failed, ...rest].sort(
    (a, b) => GROUP_ORDER.indexOf(a.kind) - GROUP_ORDER.indexOf(b.kind),
  );
}

export function problemGroups(problems: DeskProblem[]): ProblemGroup[] {
  const groups: ProblemGroup[] = [];
  for (const p of problems) {
    const last = groups[groups.length - 1];
    if (last?.kind === p.kind) last.problems.push(p);
    else groups.push({ kind: p.kind, problems: [p] });
  }
  return groups;
}

/** Menyudagi son ham, sahifadagi son ham shundan — ikki xil bo'lmasin. */
export function problemCount(report: Board): number {
  return deskProblems(report).length;
}

/**
 * «Berilmagan» — hali KECHIKMAGANLARI. Kechikkani «Hal qilish kerak» da turadi:
 * ilgari bitta ish ikki ro'yxatda takrorlanardi.
 */
export function waitingOrders(report: Pick<LogisticsReport, 'unassigned'>): LogisticsOrderCard[] {
  const rank = (o: LogisticsOrderCard) => (o.isUrgent ? 0 : o.urgency === 'today' ? 1 : 2);
  const time = (o: LogisticsOrderCard) =>
    new Date(o.deadlineAt ?? o.scheduledAt ?? 8.64e15).getTime();
  return [...report.unassigned.pickup, ...report.unassigned.delivery]
    .filter((o) => !o.late)
    .sort((a, b) => rank(a) - rank(b) || time(a) - time(b));
}

/** Korxona chegarasi (`DispatchRules`): oldinda nechta olib kelish. */
export type LoadLimits = { pickupAhead: number };

/** Server `suggestionAtLimit` bilan bir ma'no — oyna shu odamga e'tiroz bildirmasin. */
function atLimit(d: LogisticsDriver, phase: 'pickup' | 'delivery', limits: LoadLimits): boolean {
  if (phase === 'delivery') return d.delivery.orders.some((o) => o.step === 'assigned');
  const ahead = d.pickup.orders.filter((o) => o.step === 'assigned' || o.step === 'en_route');
  return ahead.length >= limits.pickupAhead;
}

/**
 * Tugmada NOMI yoziladigan haydovchi. Faqat hozir ola oladigan odam: ishni
 * boshlamagan, oxirgi buyurtmalarini tugatayotgan, shu buyurtmani bugun
 * qaytargan yoki yuki to'lgan haydovchini aytish dispetcherni adashtirardi.
 * Hech kim topilmasa nom aytilmaydi — oynada tizim tavsiyasi turadi.
 */
export function suggestDriver(
  order: LogisticsOrderCard,
  drivers: LogisticsDriver[],
  limits: LoadLimits | null,
): { driver: LogisticsDriver; distanceKm: number | null } | null {
  const able = drivers.filter(
    (d) =>
      d.presence === 'working' &&
      d.onDuty !== false &&
      !d.broken &&
      !d.lastOrders &&
      !d.returning &&
      d.workerId !== order.returned?.driverId &&
      !(limits && atLimit(d, order.phase, limits)),
  );
  const best = rankDrivers(order, able)[0];
  return best ? { driver: best.driver, distanceKm: best.distanceKm } : null;
}

/**
 * «Davronga», «Otabekka», «Shavqqa»: ismga jo'nalish qo'shimchasi. Boshqa
 * tillarda ism o'zicha qoladi (matn `{{driver}}` ni oladi).
 */
export function nameToUz(name: string): string {
  const last = name.trim().slice(-1).toLowerCase();
  if (last === 'k') return `${name}ka`;
  if (last === 'q') return `${name}qa`;
  if (last === 'к') return `${name}ка`;
  if (last === 'қ') return `${name}қа`;
  return /[а-яёўғҳ]/.test(last) ? `${name}га` : `${name}ga`;
}
