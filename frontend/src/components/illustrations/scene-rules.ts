/**
 * Qaysi holatda QAYSI rasm chiqadi — bitta sof joyda.
 *
 * Rasm ekrandagi vaziyatni aytadi, shuning uchun u HAQIQATGA mos bo'lishi
 * shart (foydalanuvchi bilan kelishilgan, 2026-11-19): «kun tugadi» rasmi
 * bugun hech narsa qilmagan haydovchiga chiqmaydi, «hammasi yuvildi» rasmi
 * bugun hech narsa yuvilmagan sexga chiqmaydi, oy esa faqat kechqurun.
 * Rasm qo'shadigan yangi joy yozsang, qarorni shu yerga qo'sh.
 */

export const SCENES = [
  'dutyStart',
  'noWork',
  'dayDone',
  'returning',
  'vanLoaded',
  'pauseFuel',
  'pauseLunch',
  'pauseRepair',
  'pauseOther',
  'washDone',
  'washIdle',
  'storageFull',
  'storageEmpty',
  'customerWashing',
  'customerOnWay',
  'empty',
  'searchEmpty',
  'notFound',
  'mapEmpty',
] as const;

export type SceneName = (typeof SCENES)[number];

/** Toshkent soati — brauzer mintaqasiga qaramaydi. */
export function tashkentHour(now: Date = new Date()): number {
  const h = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Asia/Tashkent',
  }).format(now);
  return Number(h) % 24;
}

/** Kechqurun / tun — osmonda oy, aks holda quyosh. */
export function isEvening(now: Date = new Date()): boolean {
  const h = tashkentHour(now);
  return h >= 18 || h < 5;
}

/**
 * Haydovchi «Hozir» ekrani bo'sh bo'lganda. Kun TUGADI — faqat ish kuni
 * ochiq, manzil va mashinada yuk qolmagan VA bugun kamida bitta ish
 * bajarilgan bo'lsa. Hali hech narsa qilmagan haydovchiga bu yolg'on bo'lardi.
 */
export function driverIdleScene(opts: {
  dutyActive: boolean;
  /** Ish kuni bugun «Ishni tugatish» bilan yopilgan. */
  dutyEnded: boolean;
  dayDone: boolean;
  doneToday: number;
}): SceneName {
  if (!opts.dutyActive) return opts.dutyEnded && opts.doneToday > 0 ? 'dayDone' : 'dutyStart';
  if (opts.dayDone && opts.doneToday > 0) return 'dayDone';
  return 'noWork';
}

/**
 * Manzil yo'q, lekin mashinada gilam bor (masalan kechadan qolgan yoki sexga
 * topshirilishi kerak) — bo'sh mashina rasmi yolg'on bo'lardi.
 */
export function driverVanScene(vanCount: number): SceneName | null {
  return vanCount > 0 ? 'vanLoaded' : null;
}

const PAUSE_SCENE: Record<string, SceneName> = {
  fuel: 'pauseFuel',
  lunch: 'pauseLunch',
  repair: 'pauseRepair',
  other: 'pauseOther',
};

/** To'xtash sababi rasmni tanlaydi; noma'lum sabab — umumiy (soat). */
export function pauseScene(reason: string | null | undefined): SceneName {
  return PAUSE_SCENE[reason ?? ''] ?? 'pauseOther';
}

/** Yuvish navbati bo'sh: bugun yuvilgan bo'lsa toza gilam, aks holda bo'sh ip. */
export function washQueueScene(doneToday: number | null | undefined): SceneName {
  return (doneToday ?? 0) > 0 ? 'washDone' : 'washIdle';
}

/**
 * Ombor bo'limlari bo'sh bo'lganda. «Omborga qo'yish» navbati bo'sh-u
 * omborda buyum bor — to'la javon; ombor ham bo'sh — bo'sh javon.
 */
export function storageScene(
  section: 'pending_storage' | 'in_storage',
  inStorage: number | null | undefined,
): SceneName {
  if (section === 'pending_storage' && (inStorage ?? 0) > 0) return 'storageFull';
  return 'storageEmpty';
}

/** Mijoz Kabinetidagi bosqichni ko'rsatadigan holatlar — bot bosqichlari bilan bir xil. */
const CUSTOMER_WASHING = ['pending_intake', 'queued', 'washing', 'washed', 'packaging'];

/**
 * Mijoz buyurtmasining rasmi. Faqat sex oqimida va faqat rasm HAQIQATAN mos
 * bo'lgan ikki bosqichda: yuvilmoqda va yo'lda. Boshqa bosqichda rasm
 * chiqmaydi (holat belgisi qoladi).
 */
export function customerScene(order: {
  status: string;
  fulfillmentMode: string;
}): SceneName | null {
  if (order.fulfillmentMode !== 'workshop') return null;
  if (CUSTOMER_WASHING.includes(order.status)) return 'customerWashing';
  if (order.status === 'out_for_delivery') return 'customerOnWay';
  return null;
}
