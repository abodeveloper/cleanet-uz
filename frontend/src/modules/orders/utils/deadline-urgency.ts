/**
 * Muddat urgensi — web va mobil ulashilgan.
 * Backend `deadline-urgency.util.ts` bilan bir xil qoida (Tashkent kuni).
 */

import { timeWindowDeadline, type TimeWindowKind } from './time-window';

const BUSINESS_OFFSET_MS = 5 * 60 * 60 * 1000;

export type DeadlineUrgency = 'overdue' | 'today' | 'upcoming' | null;
/**
 * Muddat qayerdan keldi:
 * - `delivery` — rejalashtirilgan yetkazish,
 * - `promise` — tayyor bo'lish muddati (sex oqimi, `promisedAt`),
 * - `visit`   — joyida yuvish TASHRIFI (u yerda topshirish degan bosqich yo'q).
 */
export type DeadlineSource = 'delivery' | 'promise' | 'visit';
/** Yopilgan buyurtma: muddatga nisbatan natija. */
export type DeadlineClosedOutcome = 'on_time' | 'late';

function businessDayStartUtc(date: Date): Date {
  const bd = new Date(date.getTime() + BUSINESS_OFFSET_MS);
  const startWallMs = Date.UTC(
    bd.getUTCFullYear(),
    bd.getUTCMonth(),
    bd.getUTCDate(),
    0,
    0,
    0,
    0,
  );
  return new Date(startWallMs - BUSINESS_OFFSET_MS);
}

function businessDayEndUtc(date: Date): Date {
  return new Date(businessDayStartUtc(date).getTime() + 24 * 60 * 60 * 1000 - 1);
}

function toDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Kelishilgan yetkazish oralig'i — kechikish OXIRIDAN (`time-window.ts`). */
type DeliveryWindowInput = {
  deliveryScheduledAt?: Date | string | null;
  deliveryWindowEnd?: Date | string | null;
  deliveryWindowKind?: TimeWindowKind | null;
};

function deliveryDeadline(o: DeliveryWindowInput): Date | null {
  const at = toDate(o.deliveryScheduledAt);
  if (!at) return null;
  const end = toDate(o.deliveryWindowEnd);
  return timeWindowDeadline({
    at: at.toISOString(),
    end: end ? end.toISOString() : null,
    kind: o.deliveryWindowKind ?? 'exact',
  });
}

/** Qadoqlangan va undan keyingi bosqichlar (backend `READY_ITEM_STATUSES`). */
const READY_STATUSES = [
  'packaged',
  'pending_storage',
  'in_storage',
  'ready_for_delivery',
  'out_for_delivery',
  'completed',
];

/**
 * Buyurtma TAYYORMI. Asosiy manba — `readyAt` (backend `order-ready.util.ts`).
 * Javobda maydon umuman yo'q bo'lsa (eski / ixcham karta) — holatdan.
 */
export function isOrderReady(o: {
  readyAt?: Date | string | null;
  status?: string | null;
}): boolean {
  if (o.readyAt !== undefined) return Boolean(toDate(o.readyAt));
  return READY_STATUSES.includes(o.status ?? '');
}

/**
 * Sex buyurtmasining AMALDAGI muddati — backend `effectiveDeadline` va
 * `effectiveDeadlineSql` bilan BIR XIL qoida:
 *  • hali tayyor emas — tayyor bo'lish muddati (yetkazish rejasi erta
 *    bo'lsa — u);
 *  • tayyor — tayyor bo'lish muddati BAJARILGAN, faqat kelishilgan yetkazish
 *    oralig'ining oxiri; reja yo'q bo'lsa muddat yo'q (gilam mijozni
 *    kutmoqda — bu kechikish emas).
 */
export function resolveEffectiveDeadline(
  order: DeliveryWindowInput & {
    promisedAt?: Date | string | null;
    readyAt?: Date | string | null;
    status?: string | null;
  },
): { at: Date | null; source: DeadlineSource | null } {
  const delivery = deliveryDeadline(order);
  if (isOrderReady(order)) {
    return delivery ? { at: delivery, source: 'delivery' } : { at: null, source: null };
  }
  const promised = toDate(order.promisedAt);
  if (delivery && promised) {
    return delivery.getTime() <= promised.getTime()
      ? { at: delivery, source: 'delivery' }
      : { at: promised, source: 'promise' };
  }
  if (delivery) return { at: delivery, source: 'delivery' };
  if (promised) return { at: promised, source: 'promise' };
  return { at: null, source: null };
}

export function deadlineUrgencyOf(
  deadline: Date | string | null | undefined,
  now = new Date(),
): DeadlineUrgency {
  const d = toDate(deadline);
  if (!d) return null;
  const t = d.getTime();
  if (t < businessDayStartUtc(now).getTime()) return 'overdue';
  if (t <= businessDayEndUtc(now).getTime()) return 'today';
  return 'upcoming';
}

export function orderDeadlineUrgency(
  order: DeliveryWindowInput & {
    promisedAt?: string | Date | null;
    readyAt?: string | Date | null;
    status?: string | null;
  },
  now = new Date(),
): DeadlineUrgency {
  return deadlineUrgencyOf(resolveEffectiveDeadline(order).at, now);
}

export type DeadlineOrderInput = {
  deliveryScheduledAt?: string | Date | null;
  deliveryWindowEnd?: string | Date | null;
  deliveryWindowKind?: TimeWindowKind | null;
  promisedAt?: string | Date | null;
  /** Muddat keyinga ko'chirilgan bo'lsa — birinchisi: «vaqtida» shu bilan o'lchanadi. */
  originalPromisedAt?: string | Date | null;
  /** Buyurtma tayyor bo'lgan payt — tayyor bo'lish muddati shu bilan o'lchanadi. */
  readyAt?: string | Date | null;
  status?: string | null;
  deliveredAt?: string | Date | null;
  completedAt?: string | Date | null;
  /** `on_site` bo'lsa muddat boshqacha o'qiladi — pastdagi izohga qarang. */
  fulfillmentMode?: string | null;
  /**
   * Joyida yuvish: yuvuvchi manzilga YETIB KELGAN (ishni boshlagan) vaqt.
   * Shu to'lgani — tashrif bo'lib o'tgani.
   */
  pickedUpAt?: string | Date | null;
};

const CLOSED_STATUSES = ['completed', 'cancelled'];

/**
 * Ochiq buyurtma — «Kechikkan» / «Bugun».
 * Yopilgan (`completed`) — muddatga nisbatan «vaqtida» / «kechikib»
 * (yetkazilgan/yopilgan vaqt bilan solishtiriladi).
 *
 * Joyida yuvish alohida qoida bo'yicha — funksiya ichidagi izohga qarang.
 */
export function resolveOrderDeadline(
  order: DeadlineOrderInput,
  now = new Date(),
): {
  urgency: DeadlineUrgency;
  source: DeadlineSource | null;
  closedOutcome: DeadlineClosedOutcome | null;
} {
  /*
   * JOYIDA YUVISH — «topshirish muddati» degan narsa YO'Q.
   *
   * Bu rejimda `promisedAt` mijozga berilgan topshirish sanasi emas, balki
   * TASHRIF VAQTI: yuvuvchi qachon borishi. Shundan ikki xulosa chiqadi:
   *
   * 1. Signal faqat TASHRIFGACHA ma'noli — «hali borilmadi». Yuvuvchi yetib
   *    kelgach tashrif vaqti o'z-o'zidan o'tmishda qoladi, ya'ni «kechikkan»
   *    belgisi ish davom etayotgan har bir buyurtmada abadiy osilib turardi
   *    (ekranda aynan shu ko'rindi: ish 7 kun davom etgan buyurtmada
   *    «Topshirish muddati o'tgan»).
   * 2. Yopilgan buyurtmada «vaqtida/kechikib topshirildi» ham chiqarilmaydi:
   *    ish tugagan vaqtni tashrif BOSHLANISHI bilan solishtirish har doim
   *    «kechikdi» beradi — yuvish soatlab davom etadi.
   *
   * Kelishilgan vaqtga nisbatan qachon yetib kelgani bosqichlar vaqtida
   * ko'rinadi, bu yerda takrorlanmaydi.
   */
  if (order.fulfillmentMode === 'on_site') {
    const visit = toDate(order.promisedAt);
    const visitDone =
      Boolean(toDate(order.pickedUpAt)) ||
      CLOSED_STATUSES.includes(order.status ?? '');
    if (!visit || visitDone) {
      return { urgency: null, source: null, closedOutcome: null };
    }
    return {
      urgency: deadlineUrgencyOf(visit, now),
      source: 'visit',
      closedOutcome: null,
    };
  }

  if (order.status === 'completed') {
    // Yopilgan buyurtma: tayyor bo'lish muddati bo'lsa — TAYYOR bo'lgan
    // payt bilan (topshirish emas: mijoz tanlagan kech sana sexning
    // kechikishi emas). Eski javobda `readyAt` yo'q — yopilish vaqti.
    const promised = toDate(order.originalPromisedAt) ?? toDate(order.promisedAt);
    const closedAt = toDate(order.deliveredAt) ?? toDate(order.completedAt);
    if (promised) {
      const readyAt =
        order.readyAt !== undefined ? toDate(order.readyAt) : closedAt;
      if (!readyAt) return { urgency: null, source: null, closedOutcome: null };
      return {
        urgency: null,
        source: 'promise',
        closedOutcome:
          readyAt.getTime() > promised.getTime() ? 'late' : 'on_time',
      };
    }
    const delivery = deliveryDeadline(order);
    if (delivery && closedAt) {
      return {
        urgency: null,
        source: 'delivery',
        closedOutcome:
          closedAt.getTime() > delivery.getTime() ? 'late' : 'on_time',
      };
    }
    return { urgency: null, source: null, closedOutcome: null };
  }

  const { at, source } = resolveEffectiveDeadline(order);
  if (!at) {
    return { urgency: null, source: null, closedOutcome: null };
  }
  return {
    urgency: deadlineUrgencyOf(at, now),
    source,
    closedOutcome: null,
  };
}
