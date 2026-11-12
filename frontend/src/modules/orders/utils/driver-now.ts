import type { RouteDay } from './route-day';

/**
 * Haydovchining «Hozir» ekrani — web va mobil ulashadi (UI import qilinmaydi).
 * Bosh sahifadan ALOHIDA: u kun xulosasi, bu esa bajariladigan ish.
 */
export type DriverPlanDay = RouteDay | 'queue';
export const DRIVER_PLAN_DAYS: DriverPlanDay[] = ['today', 'tomorrow', 'later', 'unscheduled', 'queue'];

/** «Hozir» ichida uch savol alohida: nima qilaman, nima olib yuribman, keyin qayerga. */
export const DRIVER_NOW_TABS = ['current', 'van', 'next'] as const;
export type DriverNowTab = (typeof DRIVER_NOW_TABS)[number];

/** Ish kuni tugadimi: mijoz ham, reys ham, mashinada yuk ham qolmagan. */
export function isDriverDayDone(opts: {
  dutyActive: boolean;
  hasActive: boolean;
  routeCount: number;
  vanCount: number;
}): boolean {
  return opts.dutyActive && !opts.hasActive && opts.routeCount === 0 && opts.vanCount === 0;
}

/**
 * Mashinada JISMONAN nima bor. Yo'lga chiqilgan yetkazish ham shu yerda —
 * mijozga topshirilmaguncha gilam mashinada. Olib kelishda esa faqat
 * «Mashinaga oldim» / sex tasdig'ini kutayotganlar: mijozga ketayotgan
 * (`en_route`) hali yuk emas.
 */
export function driverVanCounts(
  stages:
    | { pickup?: { en_route?: number; in_van?: number }; delivery?: { en_route?: number; in_van?: number } }
    | undefined,
): { pickup: number; delivery: number; total: number } {
  const pickup = Math.max(0, stages?.pickup?.in_van ?? 0);
  const delivery = Math.max(
    0,
    (stages?.delivery?.in_van ?? 0) + (stages?.delivery?.en_route ?? 0),
  );
  return { pickup, delivery, total: pickup + delivery };
}

/**
 * Eski `/tasks?phase=…&stage=…` havolalari (bildirishnoma, xatcho'p, eski
 * mobil) yangi joyga: navbat va biriktirilganlar — «Reja», yo'ldagi va
 * mashinadagi — «Hozir», tarix — «Natijalarim». `null` — yo'naltirish shart emas.
 */
export function legacyDriverTaskHref(
  phase: string | null,
  stage: string | null,
  view: string | null,
): string | null {
  if (view === 'map') return '/tasks/plan?view=map';
  if (!phase && !stage) return null;
  if (phase === 'route') return '/tasks';
  if (phase === 'pickup-done' || stage === 'picked_up') return '/my-work';
  if (stage === 'delivered') return '/my-work?tab=delivered';
  if (stage === 'en_route' || stage === 'in_van' || stage === 'delivering') return '/tasks?tab=van';
  if (stage === 'assigned') return '/tasks/plan';
  return '/tasks/plan?day=queue';
}

/** Yana qancha manzil qolgan: sex to'xtashi manzil sanalmaydi, hozirgi mijoz qo'shiladi. */
export function driverRemainingStops(order: string[], hasActive: boolean): number {
  return order.filter((key) => key !== 'workshop').length + (hasActive ? 1 : 0);
}

/**
 * Sex birinchi — yuklash: «Hozir»da faqat sex kartasi (olinadiganlar uning
 * ichida). Reysda sexdan keyin turgan `in_van` / held qatorlarini kesib
 * olish xato edi — pastda «Yo'lga chiqish» va takroriy kartalar chiqardi.
 */
export function driverWorkshopLoadVisible<T>(
  entries: T[],
  opts: {
    isWorkshop: (entry: T) => boolean;
    isPendingLoad: (entry: T) => boolean;
  },
): T[] {
  return entries.filter((e) => opts.isWorkshop(e) || opts.isPendingLoad(e));
}

/** Haydovchi kunining bosqichlari: yuklash → reys → yo'lda → sexga → tugadi. */
export const DRIVER_FLOW_STEPS = ['load', 'route', 'road', 'return', 'done'] as const;
export type DriverFlowStep = (typeof DRIVER_FLOW_STEPS)[number] | 'off';

/**
 * Hozirgi bosqich. Safar faqat birinchi manzilga yo'lga chiqilganda
 * boshlanadi, shuning uchun yuklash va reys tuzish safardan OLDIN turadi.
 */
export function driverFlowStep(input: {
  dutyActive: boolean;
  tripMode: 'plan' | 'live' | 'paused' | 'returning';
  hasActive: boolean;
  toLoad: number;
  order: string[];
  vanPickups: number;
  /** Kechadan mashinada qolgan olingan gilam — birinchi ish topshirish. */
  overnightVan?: number;
}): DriverFlowStep {
  const stops = input.order.filter((key) => key !== 'workshop').length;
  if (input.tripMode === 'returning') return 'return';
  // Kechadan qolgan gilam: mashinada yuk bor, shuning uchun safar «jonli»
  // tiklanadi — bu tekshiruv undan oldin turishi shart.
  if (input.dutyActive && !input.hasActive && (input.overnightVan ?? 0) > 0) return 'return';
  if (input.tripMode !== 'plan') {
    if (input.hasActive || stops > 0) return 'road';
    return input.vanPickups > 0 ? 'return' : 'done';
  }
  if (input.hasActive) return 'road';
  if (!input.dutyActive) return 'off';
  if (input.toLoad > 0) return 'load';
  if (stops > 0) return 'route';
  return input.vanPickups > 0 ? 'return' : 'done';
}

/**
 * Haydovchining BUGUNGI ishi: reys (vaqt bilan) va undan keyin taxminiy
 * nuqtali olib kelishlar. Bosqich, «qolgan manzil» va «Yo'lga chiqish» shu
 * ro'yxatdan — aks holda faqat taxminiy olib kelish qolgan kun «tugadi»
 * bo'lib ko'rinardi.
 */
export function driverTodayKeys(route: { order: string[]; loose?: string[] } | null | undefined): string[] {
  if (!route) return [];
  return [...route.order, ...(route.loose ?? [])];
}

/** Reysdagi birinchi mijoz: «Yo'lga chiqish» shunga boshlanadi. */
export function firstRouteStop(
  order: string[],
): { phase: 'pickup' | 'delivery'; orderId: string } | null {
  const key = order.find((k) => k !== 'workshop');
  if (!key) return null;
  const [phase, orderId] = key.split(':');
  return { phase: phase === 'pickup' ? 'pickup' : 'delivery', orderId };
}
