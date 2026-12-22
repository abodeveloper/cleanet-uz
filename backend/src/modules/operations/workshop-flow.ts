import {
  addDays,
  isoWeekdayOf,
  workDateOf,
} from '../../common/settings/attendance-rules';
import {
  isWorkingDate,
  type WorkCalendar,
} from '../../common/settings/work-calendar';
import {
  isTooLong,
  type PaceStage,
} from '../../common/utils/workshop-pace.util';
import { roundMinutes } from './workshop-analysis';

/**
 * «TAHLIL» tabi (egasi, 2026-12-23): bir haftada tsexga nechta buyum keldi,
 * nechtasi tayyor bo'ldi, buyurtmalar vaqtida bo'ldimi va kechikkani NEGA.
 * Qoidalar shu yerda, so'rovlar — `workshop-flow.query.ts`.
 */

export type FlowItem = {
  /** Navbatga tushgan va yuvishga tayyor bo'lgan paytlar (qayta yuvish ham). */
  arrivals: Date[];
  /** Qadoqlangan paytlar. */
  finishes: Date[];
  /** Bekor qilingan yoki yo'qolgan. */
  removedAt: Date | null;
};

/** Buyum tsexda tugallanmay turgan bir oraliq. */
export type FlowSpan = {
  in: Date;
  out: Date | null;
  how: 'finished' | 'removed' | null;
};

/**
 * Kelgan − tayyor bo'lgan = to'planib qolgan: uch son BITTA oraliqlardan sanaladi,
 * aks holda ekranda 29 + 62 − 54 boshqa songa teng chiqardi. Tayyor buyum qayta
 * yuvishga qaytsa — yangi kelish: tsex uni ikkinchi marta ishlaydi. Tayyor
 * bo'lmasdan qaytgani esa shu oraliqning o'zi.
 */
export function flowSpansOf(item: FlowItem): FlowSpan[] {
  const events = [
    ...item.arrivals.map((at) => ({ at, type: 'in' as const })),
    ...item.finishes.map((at) => ({ at, type: 'out' as const })),
  ].sort((a, b) => +a.at - +b.at || (a.type === 'in' ? -1 : 1));
  const spans: FlowSpan[] = [];
  const open = () => {
    const last = spans.at(-1);
    return last && !last.out ? last : null;
  };
  for (const { at, type } of events) {
    const now = open();
    if (type === 'in') {
      if (!now) spans.push({ in: at, out: null, how: null });
    } else if (now) {
      now.out = at;
      now.how = 'finished';
    } else if (!spans.length) {
      // Qachon kelgani yozilmagan eski buyum: hisob buzilmasin, shu payt kelgan.
      spans.push({ in: at, out: at, how: 'finished' });
    }
  }
  const last = open();
  if (last && item.removedAt) {
    last.out = item.removedAt > last.in ? item.removedAt : last.in;
    last.how = 'removed';
  }
  return spans;
}

/** Dushanbadan yakshanbagacha; `date` — shu haftaning istalgan kuni. */
export const weekStartOf = (date: string) =>
  addDays(date, 1 - isoWeekdayOf(date));

/** Haftaning oxirgi ish kuni: sarlavhada «14–19-dekabr» (yakshanbasiz). */
export function weekEndOf(start: string, calendar: WorkCalendar | null) {
  for (let i = 6; i > 0; i--) {
    const date = addDays(start, i);
    if (isWorkingDate(calendar, date)) return date;
  }
  return start;
}

export type FlowWeek = {
  days: { date: string; arrived: number; finished: number }[];
  /** Hafta boshida va oxirida tugallanmagan. */
  before: number;
  after: number;
  arrived: number;
  finished: number;
  removed: number;
};

/**
 * Dam olish kuni faqat o'sha kuni ish bo'lgan bo'lsa ko'rinadi. Joriy haftada
 * bugundan keyingi kun chiqmaydi: bo'sh ustun «hech narsa qilinmadi» deb o'qilardi.
 */
export function flowWeekOf(
  spans: FlowSpan[],
  week: { start: string; from: Date; to: Date; now: Date },
  calendar: WorkCalendar | null,
): FlowWeek {
  const { from, to } = week;
  const inside = (d: Date | null) => Boolean(d && d >= from && d < to);
  const today = workDateOf(week.now);
  const arrived = spans.filter((s) => inside(s.in));
  const left = spans.filter((s) => inside(s.out));
  const finished = left.filter((s) => s.how === 'finished');
  const countOn = (dates: Date[], day: string) =>
    dates.filter((d) => workDateOf(d) === day).length;
  const days = Array.from({ length: 7 }, (_, i) => addDays(week.start, i))
    .filter((date) => date <= today)
    .map((date) => ({
      date,
      arrived: countOn(
        arrived.map((s) => s.in),
        date,
      ),
      finished: countOn(
        finished.map((s) => s.out!),
        date,
      ),
    }))
    .filter((d) => d.arrived || d.finished || isWorkingDate(calendar, d.date));
  const openAt = (at: Date) =>
    spans.filter((s) => s.in < at && !(s.out && s.out < at)).length;
  return {
    days,
    before: openAt(from),
    after: openAt(to),
    arrived: arrived.length,
    finished: finished.length,
    removed: left.length - finished.length,
  };
}

export type DueOrder = {
  orderId: string;
  orderNumber: string;
  customerName: string;
  /** Birinchi va'da: muddatni surish kechikishni o'chirmaydi. */
  deadline: Date;
  /** Hamma buyumi tayyor bo'lgan payt; hali tayyor emas — `null`. */
  readyAt: Date | null;
};

export const isOnTime = (o: Pick<DueOrder, 'deadline' | 'readyAt'>) =>
  Boolean(o.readyAt && o.readyAt <= o.deadline);

export type LateJob = 'wash' | 'pack' | 'work' | 'dry';
export type LateStep = {
  itemId: string;
  job: LateJob;
  workName: string | null;
  stage: PaceStage;
  from: Date;
  /** Ish daqiqalari: sabab shundan topiladi, tun kutish emas. */
  worked: number;
  /** Oddiy soat bo'yicha — ekranda shu ko'rinadi (`ItemDelay.minutes` kabi). */
  minutes: number;
  usual: number | null;
};
export type LateItem = {
  itemId: string;
  shortId: string;
  kindName: string;
  arrivedAt: Date | null;
  /** Tayyor bo'lguncha qayta yuvishga qaytgan. */
  returned: boolean;
  /** Shu turga kelganidan tayyor bo'lguncha odatda ketadigan vaqt (daqiqa). */
  usualTotal: number | null;
};

export const LATE_REASONS = [
  'arrived_late',
  'rewash',
  'wait',
  'slow',
  'short',
  'unknown',
] as const;
export type LateReasonType = (typeof LATE_REASONS)[number];

export type OrderReason = {
  type: LateReasonType;
  job: LateJob | null;
  workName: string | null;
  item: LateItem | null;
  /** Qancha kutgan / ishlangan; `short` da — qancha vaqt berilgan. */
  minutes: number | null;
  usual: number | null;
};

/** Odatdagidan shuncha ortiq bo'lmasa sabab deyilmaydi. */
const MIN_EXCESS = 60;
/** «1 kun berilgan, odatda 1 kun ketadi» — sabab emas. */
const SHORT_SHARE = 0.8;

/**
 * Har kechikkan buyurtmaga BITTA sabab — qatorlar yig'indisi kechikkanlar soniga
 * teng chiqadi. Avval nimadir noodatiy bo'lganmi, keyin muddat qisqami: navbatda
 * uzoq turgan gilamga «muddat qisqa» deyilsa, asl sabab yopilib qolardi.
 * Topilmasa `unknown`: o'xshashini tanlab qo'yish odamni noto'g'ri ishga yo'llardi.
 */
export function lateReasonOf(
  order: Pick<DueOrder, 'deadline'>,
  items: LateItem[],
  steps: LateStep[],
): OrderReason {
  const base = { job: null, workName: null, minutes: null, usual: null };
  const itemOf = (id: string) => items.find((i) => i.itemId === id) ?? null;

  const lateIn = items.find(
    (i) => i.arrivedAt && i.arrivedAt >= order.deadline,
  );
  if (lateIn) return { ...base, type: 'arrived_late', item: lateIn };

  const back = items.find((i) => i.returned);
  if (back) return { ...base, type: 'rewash', item: back };

  const excess = (s: LateStep) => s.worked - (s.usual ?? 0);
  const [worst] = steps
    // Muddatdan keyin boshlangan kutish kechikishning sababi emas, davomi.
    .filter(
      (s) =>
        s.from < order.deadline &&
        isTooLong(s.worked, s.stage, s.usual) &&
        excess(s) >= MIN_EXCESS,
    )
    .sort((a, b) => excess(b) - excess(a));
  if (worst) {
    return {
      type: worst.stage === 'waiting' ? 'wait' : 'slow',
      job: worst.job,
      workName: worst.workName,
      item: itemOf(worst.itemId),
      minutes: worst.minutes,
      usual: worst.usual,
    };
  }

  const [short] = items
    .flatMap((item) => {
      if (!item.arrivedAt || !item.usualTotal) return [];
      const given = Math.round((+order.deadline - +item.arrivedAt) / 60_000);
      return given <= item.usualTotal * SHORT_SHARE ? [{ item, given }] : [];
    })
    .sort(
      (a, b) => a.given / a.item.usualTotal! - b.given / b.item.usualTotal!,
    );
  if (short) {
    return {
      ...base,
      type: 'short',
      item: short.item,
      minutes: short.given,
      usual: short.item.usualTotal,
    };
  }
  return { ...base, type: 'unknown', item: null };
}

export type LateRow = {
  type: LateReasonType;
  job: LateJob | null;
  workName: string | null;
  /** Hammasi bir turdagi buyum bo'lsa — nomi. */
  kindName: string | null;
  minutes: number | null;
  usual: number | null;
  orders: {
    orderId: string;
    orderNumber: string;
    customerName: string;
    lateMinutes: number;
    /** Hali tayyor emas: kechikish davom etyapti. */
    open: boolean;
    kindName: string | null;
    shortId: string | null;
    minutes: number | null;
  }[];
};

const mean = (values: (number | null)[]): number | null => {
  const known = values.filter((v): v is number => v !== null);
  // Bir qismida «odatda» noma'lum bo'lsa umumiy son ham aytilmaydi.
  return known.length && known.length === values.length
    ? Math.round(known.reduce((s, v) => s + v, 0) / known.length)
    : null;
};

const round = (minutes: number | null) =>
  minutes === null ? null : roundMinutes(minutes);

/** Ko'pi tepada, sababi topilmagani oxirida; ichida — eng ko'p kechikkani birinchi. */
export function lateRowsOf(
  late: { order: DueOrder; reason: OrderReason }[],
  now: Date,
): LateRow[] {
  const groups = new Map<string, typeof late>();
  for (const l of late) {
    const { type, job, workName } = l.reason;
    const key = `${type}|${job}|${workName?.trim().toLowerCase()}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  return [...groups.values()]
    .map((group): LateRow => {
      const { type, job, workName } = group[0].reason;
      const kinds = new Set(group.map((l) => l.reason.item?.kindName ?? null));
      return {
        type,
        job,
        workName,
        kindName: kinds.size === 1 ? [...kinds][0] : null,
        minutes: round(mean(group.map((l) => l.reason.minutes))),
        usual: round(mean(group.map((l) => l.reason.usual))),
        orders: group
          .map(({ order, reason }) => ({
            orderId: order.orderId,
            orderNumber: order.orderNumber,
            customerName: order.customerName,
            lateMinutes: roundMinutes(
              (+(order.readyAt ?? now) - +order.deadline) / 60_000,
            ),
            open: !order.readyAt,
            kindName: reason.item?.kindName ?? null,
            shortId: reason.item?.shortId ?? null,
            minutes: round(reason.minutes),
          }))
          .sort((a, b) => b.lateMinutes - a.lateMinutes),
      };
    })
    .sort(
      (a, b) =>
        Number(a.type === 'unknown') - Number(b.type === 'unknown') ||
        b.orders.length - a.orders.length ||
        LATE_REASONS.indexOf(a.type) - LATE_REASONS.indexOf(b.type),
    );
}
