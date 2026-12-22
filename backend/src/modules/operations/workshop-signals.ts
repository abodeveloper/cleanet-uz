import { OrderLifecycleStatus } from '../../common/enums';
import { businessDateKey } from '../../common/utils/business-time.util';
import type { ItemPathStep } from '../../common/utils/item-path.util';
import type { ItemDelay, ItemStep } from '../../common/utils/item-step.util';
import {
  addWorkMinutes,
  paceWork,
  workMinutesBetween,
  type PaceJob,
  type WorkshopPace,
} from '../../common/utils/workshop-pace.util';

/**
 * «E'TIBOR KERAK» — sexdagi signallar. Bo'limning «Asosiy» sahifasi, «Umumiy»
 * dagi «N ta masala», menyudagi son — hammasi shu ikki funksiyadan: har biri
 * o'zicha sanasa sonlar yana bir-biriga to'g'ri kelmay qolardi.
 * Sof funksiyalar: baza so'rovi yo'q, matn ekranda (to'rt tilda).
 */

export type SignalItem = {
  itemId: string;
  shortId: string;
  orderId: string;
  kindKey: string;
  kindName: string;
  step: ItemStep | null;
  delay: ItemDelay | null;
  /** Navbatdagi yoki ketayotgan qo'shimcha ish nomi. */
  workName: string | null;
  /** Hozir kim ishlayapti (ishda turgan buyumda). */
  workers: string[];
};

/** Shu ishni qila oladigan odamlarning hozirgi holati. */
export type JobStaff = {
  /** Bugun ishga kelmagan (davomat yoqilgan korxonada). */
  absent: string[];
  /** Boshqa ish bilan band: nima qilyapti. */
  busy: { name: string; doing: PaceJob; workName: string | null }[];
  /** Ishda va bo'sh. */
  free: string[];
};

type SignalJob = {
  job: 'wash' | 'pack' | 'dry' | 'work';
  workName: string | null;
  /** Bo'lim sahifasidagi bosqich (`WorkshopLineStep.key`); quritish — qadoqlashda. */
  stepKey: string;
};

export type LineSignal =
  | (SignalJob & {
      type: 'waiting';
      kindName: string;
      count: number;
      /** Eng uzoq kutgani (daqiqa) va odatda qancha; tarix kam bo'lsa `null`. */
      oldestMinutes: number;
      usualMinutes: number | null;
      staff: JobStaff;
    })
  | (SignalJob & {
      type: 'active';
      kindName: string;
      shortId: string;
      orderId: string;
      minutes: number;
      usualMinutes: number | null;
      workers: string[];
    })
  | { type: 'unheld'; job: 'wash' | 'pack'; shortIds: string[] }
  | {
      type: 'inactive';
      job: 'wash' | 'pack';
      worker: string;
      reason: 'blocked' | 'no_access';
      count: number;
    };

const jobOf = (job: PaceJob, workName: string | null): SignalJob =>
  job === 'wash' || job === 'pack' || job === 'dry'
    ? { job, workName: null, stepKey: job === 'dry' ? 'pack' : job }
    : { job: 'work', workName, stepKey: job };

/**
 * Kutayotganlar GURUH bo'lib chiqadi («3 ta parda dazmolni kutib qoldi»): har
 * buyumga alohida qator bo'lsa ro'yxat o'qilmay qolardi. Ishda turgani esa
 * bittalab — u bitta odam bilan gaplashib hal bo'ladi.
 */
export function lineSignals(input: {
  items: SignalItem[];
  unheld: Record<'wash' | 'pack', SignalItem[]>;
  inactive: {
    worker: string;
    reason: 'blocked' | 'no_access';
    job: 'wash' | 'pack';
    count: number;
  }[];
  staffOf: (job: PaceJob, item: SignalItem) => JobStaff;
}): LineSignal[] {
  const late = input.items.filter((i) => i.delay?.late);
  const groups = new Map<string, SignalItem[]>();
  for (const item of late) {
    if (item.delay!.stage !== 'waiting') continue;
    const key = `${item.kindKey}|${item.delay!.job}`;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const waiting = [...groups.values()]
    .map((items): LineSignal & { type: 'waiting' } => {
      const oldest = items.reduce((a, b) =>
        b.delay!.minutes > a.delay!.minutes ? b : a,
      );
      const delay = oldest.delay!;
      return {
        type: 'waiting',
        ...jobOf(delay.job, oldest.workName),
        kindName: oldest.kindName,
        count: items.length,
        oldestMinutes: delay.minutes,
        usualMinutes: delay.usual,
        staff: input.staffOf(delay.job, oldest),
      };
    })
    .sort((a, b) => b.count - a.count || b.oldestMinutes - a.oldestMinutes);
  const unheldIds = new Set(
    [...input.unheld.wash, ...input.unheld.pack].map((i) => i.itemId),
  );
  const active = late
    // Egasiz buyum pastda o'z qatorida — bir buyum ikki marta chiqmasin.
    .filter((i) => i.delay!.stage === 'active' && !unheldIds.has(i.itemId))
    .sort((a, b) => b.delay!.minutes - a.delay!.minutes)
    .map((i): LineSignal => ({
      type: 'active',
      ...jobOf(i.delay!.job, i.workName),
      kindName: i.kindName,
      shortId: i.shortId,
      orderId: i.orderId,
      minutes: i.delay!.minutes,
      usualMinutes: i.delay!.usual,
      workers: i.workers,
    }));
  const unheld = (['wash', 'pack'] as const).flatMap((job): LineSignal[] =>
    input.unheld[job].length
      ? [
          {
            type: 'unheld',
            job,
            shortIds: input.unheld[job].map((i) => i.shortId),
          },
        ]
      : [],
  );
  return [
    ...waiting,
    ...unheld,
    ...input.inactive.map((i): LineSignal => ({ type: 'inactive', ...i })),
    ...active,
  ];
}

/** Sexda ishi tugagan va buyurtmadan chiqib ketmagan buyum. */
const READY: readonly string[] = [
  OrderLifecycleStatus.PACKAGED,
  OrderLifecycleStatus.PENDING_STORAGE,
  OrderLifecycleStatus.IN_STORAGE,
  OrderLifecycleStatus.READY_FOR_DELIVERY,
  OrderLifecycleStatus.OUT_FOR_DELIVERY,
  OrderLifecycleStatus.COMPLETED,
];
export const isReadyInWorkshop = (status: string) => READY.includes(status);

/** Alohida yetkazsa bo'ladigan holatlar — `splitOrder` bilan bir xil. */
const SPLITTABLE: readonly string[] = [
  OrderLifecycleStatus.PACKAGED,
  OrderLifecycleStatus.IN_STORAGE,
  OrderLifecycleStatus.READY_FOR_DELIVERY,
];
export const isSplittable = (status: string) => SPLITTABLE.includes(status);

/**
 * Buyum ENG ERTA qachon tayyor bo'ladi: hech qayerda navbat kutmaydi deb. Vaqti
 * noma'lum ish 0 sanaladi — shuning uchun natija pastki chegara va «ulgurmasligi
 * mumkin» faqat haqiqatan ulgurmaydigan buyurtmada chiqadi. Ish tunda yurmaydi,
 * quritish yuradi.
 */
export function earliestReady(input: {
  path: ItemPathStep[];
  kind: string;
  pace: WorkshopPace;
  delay: ItemDelay | null;
  dryReadyAt: Date | null;
  dryingMinutes: number | null | undefined;
  now: Date;
}): Date {
  const { pace, kind, now, delay } = input;
  let t = now;
  for (const step of input.path) {
    if (step.state === 'done') continue;
    const current = step.state === 'now';
    if (step.kind === 'dry') {
      if (current) {
        if (input.dryReadyAt && input.dryReadyAt > t) t = input.dryReadyAt;
      } else {
        t = new Date(t.getTime() + (input.dryingMinutes ?? 0) * 60_000);
      }
      continue;
    }
    const job: PaceJob =
      step.kind === 'work' ? paceWork(step.name ?? '') : step.kind;
    const usual = pace.usual(kind, job, 'active') ?? 0;
    const spent =
      current && delay?.stage === 'active'
        ? workMinutesBetween(pace.clock, delay.since, now)
        : 0;
    t = addWorkMinutes(pace.clock, t, Math.max(0, usual - spent));
  }
  return t;
}

export type OrderSignalItem = {
  kindName: string;
  status: string;
  /** Sexdagi bosqichi; qabul kutayotgan yoki tayyor buyumda `null`. */
  step: ItemStep | null;
  workName: string | null;
  packagedAt: Date | null;
  /** Tayyor bo'lmagan buyumda — `earliestReady`. */
  readyBy: Date | null;
  /** Qolgan hamma ishining me'yori bor: faqat shunda soat aytiladi. */
  known: boolean;
};

type Part = { kindName: string; count: number };

export type OrderSignal =
  | {
      type: 'partial';
      ready: Part[];
      readySince: Date;
      waiting: (Part & { step: ItemStep | null; workName: string | null })[];
      /** Tayyor bo'lish muddati o'tib ketgan. */
      overdue: boolean;
      readyAt: Date | null;
    }
  | {
      type: 'overdue' | 'risk';
      deadline: Date;
      /** Buyurtmani ushlab turgan buyum. */
      kindName: string;
      step: ItemStep | null;
      workName: string | null;
      /**
       * Bundan oldin tayyor bo'lolmaydi. Vaqt oralig'i EMAS: ichiga tun kirib
       * ketib, 10 daqiqalik qadoqlash «15 soat kerak» bo'lib ko'rinardi.
       */
      readyAt: Date | null;
    };

/** Tayyor bo'lish vaqti TEPAGA yaxlitlanadi (boshlash vaqti — pastga). */
export const halfHourUp = (date: Date) =>
  new Date(Math.ceil(date.getTime() / HALF_HOUR) * HALF_HOUR);
const HALF_HOUR = 30 * 60_000;

function group<T extends { kindName: string }>(
  items: T[],
  key: (i: T) => string,
): [T, number][] {
  const map = new Map<string, [T, number]>();
  for (const i of items) {
    const seen = map.get(key(i));
    if (seen) seen[1] += 1;
    else map.set(key(i), [i, 1]);
  }
  return [...map.values()];
}

/**
 * Bitta buyurtmaga BITTA signal. Qismi tayyor bo'lsa shu aytiladi: uni darrov
 * hal qilsa bo'ladi (tayyorini alohida yetkazish). Bugun tayyor bo'lgan qism hali
 * «ushlab turibdi» emas — aks holda har ko'p buyumli buyurtma signal berardi.
 */
export function orderSignal(
  items: OrderSignalItem[],
  deadline: Date | null,
  now: Date,
): OrderSignal | null {
  const waiting = items.filter((i) => !isReadyInWorkshop(i.status));
  if (!waiting.length) return null;
  const ready = items.filter((i) => isSplittable(i.status) && i.packagedAt);
  const overdue = Boolean(deadline && deadline < now);
  const since = ready.reduce<Date | null>(
    (min, i) => (!min || i.packagedAt! < min ? i.packagedAt : min),
    null,
  );
  const last = waiting.reduce((a, b) =>
    (b.readyBy?.getTime() ?? 0) > (a.readyBy?.getTime() ?? 0) ? b : a,
  );
  // Me'yori yo'q ish 0 sanaladi: «ertaga 03:11 da tayyor bo'ladi» chiqardi.
  const readyAt =
    last.readyBy && last.readyBy > now && waiting.every((i) => i.known)
      ? halfHourUp(last.readyBy)
      : null;
  if (since && businessDateKey(since) < businessDateKey(now)) {
    return {
      type: 'partial',
      ready: group(ready, (i) => i.kindName).map(([i, count]) => ({
        kindName: i.kindName,
        count,
      })),
      readySince: since,
      waiting: group(
        waiting,
        (i) => `${i.kindName}|${i.step}|${i.workName}`,
      ).map(([i, count]) => ({
        kindName: i.kindName,
        count,
        step: i.step,
        workName: i.workName,
      })),
      overdue,
      readyAt,
    };
  }
  if (!deadline) return null;
  if (!overdue && !(last.readyBy && last.readyBy > deadline)) return null;
  return {
    type: overdue ? 'overdue' : 'risk',
    deadline,
    kindName: last.kindName,
    step: last.step,
    workName: last.workName,
    readyAt,
  };
}
