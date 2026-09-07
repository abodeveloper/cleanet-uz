/**
 * Muddat urgensi — web va mobil ulashilgan.
 * Backend `deadline-urgency.util.ts` bilan bir xil qoida (Tashkent kuni).
 */

const BUSINESS_OFFSET_MS = 5 * 60 * 60 * 1000;

export type DeadlineUrgency = 'overdue' | 'today' | 'upcoming' | null;
/**
 * Muddat qayerdan keldi:
 * - `delivery` — rejalashtirilgan yetkazish,
 * - `promise` — mijozga berilgan topshirish muddati (sex oqimi),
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

/** Yetkazish rejasi yoki va’da — qaysi yaqinroq / mavjud. */
export function resolveEffectiveDeadline(
  deliveryScheduledAt?: Date | string | null,
  promisedAt?: Date | string | null,
): { at: Date | null; source: DeadlineSource | null } {
  const delivery = toDate(deliveryScheduledAt);
  const promised = toDate(promisedAt);
  if (delivery && promised) {
    if (delivery.getTime() <= promised.getTime()) {
      return { at: delivery, source: 'delivery' };
    }
    return { at: promised, source: 'promise' };
  }
  if (delivery) return { at: delivery, source: 'delivery' };
  if (promised) return { at: promised, source: 'promise' };
  return { at: null, source: null };
}

export function effectiveDeadline(
  deliveryScheduledAt?: Date | string | null,
  promisedAt?: Date | string | null,
): Date | null {
  return resolveEffectiveDeadline(deliveryScheduledAt, promisedAt).at;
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
  order: {
    deliveryScheduledAt?: string | Date | null;
    promisedAt?: string | Date | null;
  },
  now = new Date(),
): DeadlineUrgency {
  return deadlineUrgencyOf(
    effectiveDeadline(order.deliveryScheduledAt, order.promisedAt),
    now,
  );
}

export type DeadlineOrderInput = {
  deliveryScheduledAt?: string | Date | null;
  promisedAt?: string | Date | null;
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

  const { at, source } = resolveEffectiveDeadline(
    order.deliveryScheduledAt,
    order.promisedAt,
  );
  if (!at) {
    return { urgency: null, source: null, closedOutcome: null };
  }

  if (order.status === 'completed') {
    const closedAt = toDate(order.deliveredAt) ?? toDate(order.completedAt);
    if (closedAt) {
      return {
        urgency: null,
        source,
        closedOutcome: closedAt.getTime() > at.getTime() ? 'late' : 'on_time',
      };
    }
  }

  return {
    urgency: deadlineUrgencyOf(at, now),
    source,
    closedOutcome: null,
  };
}
