import { OrderLifecycleStatus } from '../enums';
import { dryReadyAtOf, PACK_DRYING_SQL } from './drying-ready.util';
import { pendingWorkSql, type WorkRow } from './item-works.util';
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
 */
export function itemStepOf(item: StepItem, hasWork: boolean): ItemStep | null {
  switch (item.itemStatus as OrderLifecycleStatus) {
    case OrderLifecycleStatus.QUEUED:
      return hasWork ? 'before_work' : 'wash_queue';
    case OrderLifecycleStatus.WASHING:
      return 'washing';
    case OrderLifecycleStatus.WASHED:
      if (hasWork) return 'after_work';
      return item.dryingLocation?.trim() || dryReadyAtOf(item, 0)
        ? 'drying'
        : 'pack_queue';
    case OrderLifecycleStatus.PACKAGING:
      return 'packaging';
    default:
      return null;
  }
}

const is = (status: OrderLifecycleStatus) => `item.item_status = '${status}'`;

/**
 * Xuddi shu qoida so'rovlar uchun (`item` taxallusi). Funksiya bilan bir xilligini
 * `orders-lifecycle.int.spec.ts` («buyum bosqichi») haqiqiy bazada tekshiradi.
 */
export const ITEM_STEP_SQL: Record<ItemStep, string> = {
  before_work: `(${is(OrderLifecycleStatus.QUEUED)} AND ${pendingWorkSql('before_wash')})`,
  wash_queue: `(${is(OrderLifecycleStatus.QUEUED)} AND NOT ${pendingWorkSql('before_wash')})`,
  washing: is(OrderLifecycleStatus.WASHING),
  after_work: `(${is(OrderLifecycleStatus.WASHED)} AND ${pendingWorkSql('after_wash')})`,
  drying: `(${is(OrderLifecycleStatus.WASHED)} AND NOT ${pendingWorkSql('after_wash')} AND ${PACK_DRYING_SQL})`,
  pack_queue: `(${is(OrderLifecycleStatus.WASHED)} AND NOT ${pendingWorkSql('after_wash')} AND NOT ${PACK_DRYING_SQL})`,
  packaging: is(OrderLifecycleStatus.PACKAGING),
};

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
  return latest(
    from,
    side === 'pack' ? dryReadyAtOf(item, 0) : null,
    ...works.filter((w) => w.leg === leg).map((w) => w.doneAt),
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
