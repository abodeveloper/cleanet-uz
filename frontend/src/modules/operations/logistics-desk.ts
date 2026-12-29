import { lowerFirst } from '@/modules/text/join-text';
import type {
  LogisticsAttentionItem,
  LogisticsDriver,
  LogisticsOrderCard,
  LogisticsReport,
} from './api/operations.api';
import { formatTimeOf } from '../attendance/attendance-text';
import { driverRoute, minutesSince, rankDrivers } from './logistics-board';

/**
 * «Logistika — Bugun» sahifasining sof qatlami (nazoratchi ekrani).
 *
 * Ekran uchta savolga javob beradi va har biri shu yerda hal qilinadi:
 *  1. nima joyida emas — server «Diqqat» ro'yxati, AMAL bilan;
 *  2. har haydovchi hozir nima qilyapti — BITTA holat (`driverDeskState`);
 *  3. kimga berilmagan ish bor va kimga bersa bo'ladi (`queueRows`).
 *
 * Tarixi: sakkizta raqamli karta, bitta jumla, ro'yxatlar to'plami va
 * haydovchi-ustunli kanban — to'rttasi ham rad etilgan («kim ishda, nima
 * qilyapti — bilmayapman, hammasi qorishib ketgan»). Shuning uchun bu
 * yerda har haydovchi BITTA qator va BITTA holat: bosqichlar ro'yxati
 * qatorga chiqmaydi, u faqat haydovchi ochilganda ko'rinadi.
 */

export type DeskTone = 'bad' | 'warn' | 'road' | 'busy' | 'idle' | 'off';

export type DriverDeskState = {
  /** «Oxirgi buyurtmalar» — yangi buyurtma olmaydi. */
  lastOrders?: boolean;
  /**
   * Holat kaliti (`operations.logistics.desk.state.*`):
   *  - `atCustomer` — mijozga yetib keldi (tugma yoki joydan);
   *  - `pickupRoad` / `deliveryRoad` — mijozga ketyapti;
   *  - `pickupCarry` — gilamni oldi, sexga olib kelyapti;
   *  - `loaded` — sexdan yukladi, hali yo'lga chiqmagan;
   *  - `handover` / `returning` — sex tasdiqini kutyapti;
   *  - `waiting` — ishi bor, lekin hali boshlamagan;
   *  - `idle` — ishi yo'q; `left` / `off` — bugun ishda emas;
   *  - `notYet` — hali kelmagan, lekin ish hali boshlanmagan (yoki bir
   *    soatlik kutish ichida) — muammo emas, kulrang.
   */
  key:
    | 'atCustomer'
    /** Mashinasi buzilgan — qo'lidagi ish yurmayapti. */
    | 'broken'
    | 'pickupRoad'
    | 'deliveryRoad'
    | 'pickupCarry'
    | 'loaded'
    | 'handover'
    | 'returning'
    | 'waiting'
    | 'idle'
    | 'left'
    | 'off'
    | 'notYet';
  /** `notYet`: ish boshlanadigan payt. */
  startsAt?: string | null;
  /** Holat tegishli buyurtma (bo'lsa). */
  order: LogisticsOrderCard | null;
  /** Holat necha daqiqadan beri. */
  minutes: number | null;
  tone: DeskTone;
};

const worst = (items: LogisticsAttentionItem[]): 'bad' | 'warn' | null =>
  items.some((i) => i.severity === 'bad')
    ? 'bad'
    : items.length > 0
      ? 'warn'
      : null;

/** Haydovchiga tegishli BARCHA «Diqqat» bandlari — o'zi va buyurtmalari. */
export function driverIssues(
  d: LogisticsDriver,
  attention: LogisticsAttentionItem[],
): LogisticsAttentionItem[] {
  const own = new Set([...d.pickup.orders, ...d.delivery.orders].map((o) => o.id));
  return attention.filter(
    (i) => i.driverId === d.workerId || (i.orderId != null && own.has(i.orderId)),
  );
}

export function driverDeskState(
  d: LogisticsDriver,
  attention: LogisticsAttentionItem[],
  now: number,
): DriverDeskState {
  return { ...baseDeskState(d, attention, now), lastOrders: d.lastOrders === true };
}

function baseDeskState(
  d: LogisticsDriver,
  attention: LogisticsAttentionItem[],
  now: number,
): DriverDeskState {
  const issue = worst(driverIssues(d, attention));
  const route = driverRoute(d);
  const current = route[0] ?? null;
  const minutes = current ? minutesSince(current.since, now) : null;
  const pick = (
    key: DriverDeskState['key'],
    tone: DeskTone,
    order: LogisticsOrderCard | null = current,
  ): DriverDeskState => ({ key, order, minutes: order ? minutes : null, tone: issue ?? tone });

  if (d.broken && d.presence === 'working') return pick('broken', 'bad', null);

  // Ishda emas — qo'lida ish bo'lsa ham holat SHU (ish to'xtab turibdi,
  // «boshlamagan» deyish uni oddiy kutish qilib ko'rsatardi).
  if (d.presence !== 'working') {
    // Ish hali boshlanmagan — «kelmagan» qizil emas, kulrang: ertalab
    // butun jamoa muammo bo'lib ko'rinardi (`isAwayFromWork`, server).
    if (d.presence === 'off' && d.away === false) {
      return {
        key: 'notYet',
        startsAt: d.startsAt ?? null,
        order: null,
        minutes: null,
        tone: issue ?? 'off',
      };
    }
    return {
      key: d.presence === 'left' ? 'left' : 'off',
      order: null,
      minutes: null,
      tone: current ? issue ?? 'warn' : 'off',
    };
  }
  if (!current) return pick('idle', 'idle', null);
  switch (current.step) {
    case 'en_route':
      if (current.visit?.atCustomerSince) {
        // Mijoz oldida — vaqt yetib kelgan paytdan, yo'lga chiqqandan emas.
        return {
          key: 'atCustomer',
          order: current,
          minutes: minutesSince(current.visit.atCustomerSince, now),
          tone: issue ?? 'road',
        };
      }
      return pick(current.phase === 'pickup' ? 'pickupRoad' : 'deliveryRoad', 'road');
    case 'in_van':
      return pick(current.phase === 'pickup' ? 'pickupCarry' : 'loaded', current.phase === 'pickup' ? 'road' : 'busy');
    case 'handed_over':
      return pick('handover', 'busy');
    case 'returning':
      return pick('returning', 'busy');
    default:
      return pick('waiting', 'busy');
  }
}

/**
 * Haydovchidagi ish — TURI bo'yicha: nechta yetkazishi va nechta olib
 * kelishi bor. Ilgari «Qo'lida 3 · Navbatda 7» edi va foydalanuvchi
 * «qo'lida nima — olib kelishmi, yetkazishmi?» deb tushunmagan.
 */
export function driverLoad(d: LogisticsDriver): { delivery: number; pickup: number } {
  return { delivery: d.delivery.orders.length, pickup: d.pickup.orders.length };
}

const TONE_RANK: Record<DeskTone, number> = {
  bad: 0,
  warn: 1,
  road: 2,
  busy: 3,
  idle: 4,
  off: 5,
};

/**
 * Jadvaldagi qatorlar: ishdagi haydovchilar va ishda bo'lmasa ham qo'lida
 * buyurtmasi bor haydovchilar. Muammolilar tepada, keyin yo'ldagilar,
 * keyin band, bo'shlar pastda. Ishi yo'q va ishda bo'lmaganlar qatorga
 * chiqmaydi — ular `offDuty` da bitta jumla bo'lib turadi.
 */
export function deskRows(
  report: Pick<LogisticsReport, 'drivers' | 'attention'>,
  now: number,
): { driver: LogisticsDriver; state: DriverDeskState }[] {
  return report.drivers
    .filter((d) => d.presence === 'working' || d.totalActive > 0)
    .map((driver) => ({ driver, state: driverDeskState(driver, report.attention, now) }))
    .sort(
      (a, b) =>
        TONE_RANK[a.state.tone] - TONE_RANK[b.state.tone] ||
        a.driver.workerName.localeCompare(b.driver.workerName),
    );
}

/** Bugun ishda emas va ishi ham yo'q — jadval ostida bitta qator. */
export function offDuty(report: Pick<LogisticsReport, 'drivers'>): LogisticsDriver[] {
  return report.drivers.filter((d) => d.presence !== 'working' && d.totalActive === 0);
}

export type QueueRow = {
  order: LogisticsOrderCard;
  /** Kimga berish ma'qul — ishdagi haydovchilardan eng yaqini (taxmin emas: joy bo'lsa). */
  suggestion: { driver: LogisticsDriver; distanceKm: number | null } | null;
};

/**
 * Hech kimga berilmagan ishlar — ish tartibida (kechikkan → shoshilinch →
 * bugungi → qolgani, keyin vaqt bo'yicha) va har biriga tavsiya.
 * Tavsiya faqat ISHDAGI haydovchidan: ishda bo'lmagan odamni tavsiya
 * qilish nazoratchini adashtirardi.
 */
export function queueRows(
  report: Pick<LogisticsReport, 'drivers' | 'unassigned'>,
): QueueRow[] {
  const rank = (o: LogisticsOrderCard) =>
    o.late ? 0 : o.isUrgent ? 1 : o.urgency === 'today' ? 2 : 3;
  const time = (o: LogisticsOrderCard) =>
    new Date(o.deadlineAt ?? o.scheduledAt ?? 8.64e15).getTime();
  return [...report.unassigned.pickup, ...report.unassigned.delivery]
    .sort((a, b) => rank(a) - rank(b) || time(a) - time(b))
    .map((order) => {
      const best = rankDrivers(order, report.drivers).find((c) => c.tier < 2);
      return {
        order,
        suggestion: best ? { driver: best.driver, distanceKm: best.distanceKm } : null,
      };
    });
}

/**
 * «Diqqat» bandidagi buyurtmani topish — amal tugmasi (berish / boshqaga
 * berish) oynani shu buyurtma bilan ochadi.
 */
export function findOrder(
  report: Pick<LogisticsReport, 'drivers' | 'unassigned'>,
  orderId: string | undefined,
): LogisticsOrderCard | null {
  if (!orderId) return null;
  const all = [
    ...report.unassigned.pickup,
    ...report.unassigned.delivery,
    ...report.drivers.flatMap((d) => [...d.pickup.orders, ...d.delivery.orders]),
  ];
  return all.find((o) => o.id === orderId) ?? null;
}

/**
 * Tepadagi «sizni kutmoqda» ro'yxati — server bandlari, lekin TAKRORSIZ:
 *  - kechikkan, hech kimga berilmagan ishlar pastdagi navbatda allaqachon
 *    qizil turadi — tepada ular BITTA qator («4 ta …», pastga olib boradi);
 *  - bitta haydovchining bir nechta kechikkan buyurtmasi — BITTA qator
 *    (haydovchi paneli ochiladi). Har birini alohida qator qilish ro'yxatni
 *    bir odamning ishlari bilan to'ldirib, boshqa muammolarni ko'mardi.
 */
export type DeskAttention =
  | { type: 'item'; item: LogisticsAttentionItem }
  | { type: 'queueOverdue'; count: number }
  | {
      type: 'driverOverdue';
      driverId: string;
      driverName: string;
      driverPhone: string | null;
      orderNumbers: number[];
    };

/**
 * Bitta buyurtma — bitta qator. Bir buyurtmaga bir nechta tekshiruv tushishi
 * mumkin (kechikdi + mijozga yetib bormadi + signal yo'q), ular ketma-ket
 * uch karta bo'lib dispetcherni «uchta muammo bor» deb chalg'itardi. Qoladi:
 * qaror kutayotgani (qaytarish so'rovi), aks holda jiddiyrog'i, teng bo'lsa
 * ro'yxatda birinchisi (server tartibi).
 */
function onePerOrder(attention: LogisticsAttentionItem[]): LogisticsAttentionItem[] {
  const rank = (i: LogisticsAttentionItem) =>
    i.kind === 'return_request' ? 2 : i.severity === 'bad' ? 1 : 0;
  const best = new Map<string, LogisticsAttentionItem>();
  for (const i of attention) {
    if (!i.orderId) continue;
    const cur = best.get(i.orderId);
    if (!cur || rank(i) > rank(cur)) best.set(i.orderId, i);
  }
  return attention.filter((i) => !i.orderId || best.get(i.orderId) === i);
}

export function deskAttention(all: LogisticsAttentionItem[]): DeskAttention[] {
  const attention = onePerOrder(all);
  const out: DeskAttention[] = [];
  const queueOverdue = attention.filter((i) => i.kind === 'unassigned_overdue').length;
  if (queueOverdue > 1) out.push({ type: 'queueOverdue', count: queueOverdue });

  const overdueBy = new Map<string, LogisticsAttentionItem[]>();
  for (const i of attention) {
    if (i.kind === 'driver_overdue' && i.driverId) {
      overdueBy.set(i.driverId, [...(overdueBy.get(i.driverId) ?? []), i]);
    }
  }
  const grouped = new Set<string>();
  for (const i of attention) {
    if (i.kind === 'unassigned_overdue' && queueOverdue > 1) continue;
    if (i.kind === 'driver_overdue' && i.driverId) {
      const group = overdueBy.get(i.driverId)!;
      if (group.length > 1) {
        if (!grouped.has(i.driverId)) {
          grouped.add(i.driverId);
          out.push({
            type: 'driverOverdue',
            driverId: i.driverId,
            driverName: i.driverName ?? '',
            driverPhone: i.driverPhone ?? null,
            orderNumbers: group.map((g) => g.orderNumber).filter((n): n is number => n != null),
          });
        }
        continue;
      }
    }
    out.push({ type: 'item', item: i });
  }
  return out;
}

/**
 * Nuqta nega qizil/sariq — qatorda SABAB bilan. Haydovchi hozir vaqtida
 * yetkazayotgan bo'lsa ham boshqa buyurtmasi kechikkan bo'lishi mumkin;
 * sababsiz qizil nuqta «hozirgi safari yomon» deb o'qilardi.
 * Hozirgi buyurtmaning o'z muammosi va «ishda emas» (holatning o'zi aytadi)
 * bu yerga chiqmaydi. `more` — yana nechta.
 */
export function driverSideIssue(
  d: LogisticsDriver,
  state: DriverDeskState,
  attention: LogisticsAttentionItem[],
): { item: LogisticsAttentionItem; more: number } | null {
  // «Ishda emas» va qaytarish so'rovi — qatorda takrorlanmaydi: ular
  // «Muammolar» da qaror tugmasi bilan turadi.
  const rest = driverIssues(d, attention).filter(
    (i) =>
      i.kind !== 'absent_holds' &&
      i.kind !== 'return_request' &&
      (i.orderId == null || i.orderId !== state.order?.id),
  );
  if (rest.length === 0) return null;
  const sorted = [...rest].sort((a, b) => Number(b.severity === 'bad') - Number(a.severity === 'bad'));
  return { item: sorted[0], more: rest.length - 1 };
}

/** Holat nomi — web va mobil BIR matn («Hali kelmagan · ish 09:00 da»). */
export function deskStateLabel(
  t: (key: string, params?: Record<string, string | number>) => string,
  state: DriverDeskState,
): string {
  if (state.key === 'notYet') {
    return state.startsAt
      ? t('operations.logistics.desk.state.notYetAt', { time: formatTimeOf(state.startsAt) })
      : t('operations.logistics.desk.state.notYet');
  }
  const label = t(`operations.logistics.desk.state.${state.key}`);
  return state.lastOrders ? `${label}, ${lowerFirst(t('dispatch.duty.lastOrders'))}` : label;
}
