import { OrderLifecycleStatus } from '../enums';
import { dryReadyAtOf, DRYING_NOW_SQL, isDryingNow } from './drying-ready.util';
import {
  pendingWorkSql,
  workBegunSql,
  type WorkRow,
} from './item-works.util';
import { elapsedMinutesSince, isStageStuck } from './stage-timing.util';

/**
 * «BUYUM HOZIR QAYERDA?» — yagona javob. Doska, navbatlar, menyudagi sonlar va
 * AI har biri o'zicha hisoblardi: bir sahifada «Yuvilmoqda 0» va «4» chiqqan
 * (egasi, 2026-12-20). Yangi ro'yxat yoki son kerak bo'lsa — shu yerdan oling.
 *
 * Bu holat EMAS: bazada `item_status` o'sha-o'sha. Yangi holat mijoz xabari,
 * bot va mobil ilovaga tegardi (rad etilgan, `item-works.util.ts`).
 */
export const ITEM_STEPS = [
  'before_work',
  'wash_queue',
  'washing',
  'after_work',
  'drying',
  'pack_queue',
  'packaging',
] as const;
export type ItemStep = (typeof ITEM_STEPS)[number];

export type StepItem = {
  itemStatus: string;
  queuedAt?: Date | null;
  washingStartedAt?: Date | null;
  washedAt?: Date | null;
  dryReadyAt?: Date | null;
  dryingLocation?: string | null;
  packagingStartedAt?: Date | null;
  updatedAt?: Date | null;
};

/**
 * `hasWork` — buyum qo'shimcha ish kutyapti yoki ish ustida (`nextWork`).
 * `null` — buyum sex ishida emas (qabulda, omborda, yetkazishda).
 *
 * Yuvilgan buyum avval QURIYDI, keyin dazmol kabi ishga o'tadi (egasi,
 * 2026-12-20). Ilgari ish birinchi turardi: ho'l parda «Dazmol kutyapti» deb
 * chiqib, dazmoldan keyin yana «Qurimoqda» ga tushardi. Qurish — eslatma,
 * taqiq emas: ish erta boshlangan bo'lsa, qurigani shu bilan tasdiqlangan.
 */
export function itemStepOf(
  item: StepItem,
  hasWork: boolean,
  works: WorkRow[] = [],
  now: number = Date.now(),
): ItemStep | null {
  switch (item.itemStatus as OrderLifecycleStatus) {
    case OrderLifecycleStatus.QUEUED:
      return hasWork ? 'before_work' : 'wash_queue';
    case OrderLifecycleStatus.WASHING:
      return 'washing';
    case OrderLifecycleStatus.WASHED:
      if (isDryingNow(item, now) && !works.some((w) => w.leg === 'after_wash'))
        return 'drying';
      return hasWork ? 'after_work' : 'pack_queue';
    case OrderLifecycleStatus.PACKAGING:
      return 'packaging';
    default:
      return null;
  }
}

const is = (status: OrderLifecycleStatus) => `item.item_status = '${status}'`;
const IS_DRYING = `(${DRYING_NOW_SQL} AND NOT ${workBegunSql('after_wash')})`;

/**
 * Xuddi shu qoida so'rovlar uchun (`item` taxallusi). Funksiya bilan bir xilligini
 * `orders-lifecycle.int.spec.ts` («buyum bosqichi») haqiqiy bazada tekshiradi.
 */
export const ITEM_STEP_SQL: Record<ItemStep, string> = {
  before_work: `(${is(OrderLifecycleStatus.QUEUED)} AND ${pendingWorkSql('before_wash')})`,
  wash_queue: `(${is(OrderLifecycleStatus.QUEUED)} AND NOT ${pendingWorkSql('before_wash')})`,
  washing: is(OrderLifecycleStatus.WASHING),
  after_work: `(${is(OrderLifecycleStatus.WASHED)} AND NOT ${IS_DRYING} AND ${pendingWorkSql('after_wash')})`,
  drying: `(${is(OrderLifecycleStatus.WASHED)} AND ${IS_DRYING})`,
  pack_queue: `(${is(OrderLifecycleStatus.WASHED)} AND NOT ${IS_DRYING} AND NOT ${pendingWorkSql('after_wash')})`,
  packaging: is(OrderLifecycleStatus.PACKAGING),
};

/**
 * Quriyotgan buyum KEYINGI ishi sahifasida turadi: parda — «Dazmol» da, gilam —
 * «Qadoqlash» da. Ikkovida turganda qadoqlovchiga pardani berib, server rad
 * etardi, menyudagi son esa uni ikki marta sanardi.
 */
export const DRYING_FOR_SQL = {
  work: `(${ITEM_STEP_SQL.drying} AND ${pendingWorkSql('after_wash')})`,
  pack: `(${ITEM_STEP_SQL.drying} AND NOT ${pendingWorkSql('after_wash')})`,
} as const;

const latest = (...dates: (Date | null | undefined)[]): Date | null =>
  dates.reduce<Date | null>(
    (max, d) => (d && (!max || d > max) ? d : max),
    null,
  );

/**
 * Keyingi ish qachondan beri mumkin: navbatga tushgan yoki yuvilib QURIGAN payt,
 * oldingi qo'shimcha ish tugagani. Kutish shundan sanaladi — quritish vaqti
 * kechikish emas.
 */
export function stepReadyAt(
  item: StepItem,
  side: 'wash' | 'pack',
  works: WorkRow[] = [],
): Date | null {
  const leg = side === 'wash' ? 'before_wash' : 'after_wash';
  const from = side === 'wash' ? item.queuedAt : item.washedAt;
  if (!from) return null;
  const own = works.filter((w) => w.leg === leg);
  return latest(
    from,
    // Ish boshlangan — buyum o'sha payt quruq edi, belgilangan vaqt endi kutilmaydi.
    side === 'pack' && !own.length ? dryReadyAtOf(item, 0) : null,
    ...own.map((w) => w.doneAt),
  );
}

/** Ish jurnaliga: boshlanmagan bo'lsa ikkalasi ham bo'sh, erta boshlangan ish kutmagan. */
export function workSpan(
  startedAt: Date | null | undefined,
  readyAt: Date | null,
): { startedAt: Date | null; readyAt: Date | null } {
  if (!startedAt) return { startedAt: null, readyAt: null };
  return {
    startedAt,
    readyAt: readyAt && readyAt > startedAt ? startedAt : readyAt,
  };
}

/**
 * Buyum odatdagidan uzoq turibdimi — hamma sahifa va qo'shimcha ishlar uchun.
 * Boshlangan ishda — boshlanganidan, kutayotganda — tayyor bo'lganidan.
 */
export function isItemStuck(
  item: StepItem,
  opts: {
    /** Ochiq qo'shimcha ish boshlangan payt; bo'lmasa `null`. */
    workStartedAt?: Date | null;
    works?: WorkRow[];
    now?: number;
  } = {},
): boolean {
  const now = opts.now ?? Date.now();
  // Eski buyumda bosqich vaqti bo'sh bo'lishi mumkin: ekrandagi «qancha vaqtdan
  // beri» ham `updatedAt` dan sanaydi — belgi u bilan bir xil bo'lsin.
  const started =
    opts.workStartedAt ??
    (item.itemStatus === OrderLifecycleStatus.WASHING
      ? (item.washingStartedAt ?? item.updatedAt)
      : item.itemStatus === OrderLifecycleStatus.PACKAGING
        ? (item.packagingStartedAt ?? item.updatedAt)
        : null);
  if (started) return isStageStuck('active', elapsedMinutesSince(started, now));
  const side =
    item.itemStatus === OrderLifecycleStatus.QUEUED
      ? 'wash'
      : item.itemStatus === OrderLifecycleStatus.WASHED
        ? 'pack'
        : null;
  if (!side) return false;
  const ready = stepReadyAt(item, side, opts.works) ?? item.updatedAt;
  return Boolean(
    ready && isStageStuck('waiting', elapsedMinutesSince(ready, now)),
  );
}
