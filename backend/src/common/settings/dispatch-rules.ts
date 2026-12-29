/**
 * Buyurtmalarni haydovchilarga TAQSIMLASH — korxona sozlamasi
 * (`companies.dispatch_rules`, JSONB) va sof qoidalar (bazasiz, test qilinadi).
 *
 * Usullar (foydalanuvchi bilan kelishilgan):
 * - `manual` — hozirgidek: dispetcher beradi yoki haydovchi navbatdan oladi.
 *   STANDART («defaultlar bugungi xatti-harakat»);
 * - `suggest` — dispetcher tayinlaganda tizim eng mosini ko'rsatadi;
 * - `auto` — tizim BUGUNGI buyurtmani ishdagi haydovchiga o'zi beradi.
 *
 * Kim bergani (`AssignSource`) qoidaning markazi: dispetcher biriktirganiga
 * tizim ham, haydovchi ham TEGMAYDI; tizim bergani va haydovchi o'zi
 * olganini haydovchi sabab bilan qaytaradi va tizim qayta taqsimlaydi.
 */

import { ROUTE_DAY_START_MINUTES } from '../utils/time-window.util';

export const DISPATCH_MODES = ['manual', 'suggest', 'auto'] as const;
export type DispatchMode = (typeof DISPATCH_MODES)[number];

export interface DispatchRules {
  mode: DispatchMode;
  /**
   * «Buyurtma berish boshlanishi»: bundan oldin TIZIM bermaydi (avtomatik
   * usul). Cheklov faqat rejaga: haydovchi navbatdan o'zi ola oladi —
   * fors-major ish to'xtatmasin.
   */
  offersFrom: string;
  /**
   * «Mijozlarga borish vaqti» (Toshkent, `HH:MM`) — MIJOZ qoidasi, haydovchi
   * ish vaqti EMAS: buyurtmadan haq oladigan haydovchi vaqtini o'zi tanlaydi.
   * Faqat vaqti kelishilmagan buyurtmaga qo'llanadi; kelishilgan vaqt ustun.
   * `to` = `00:00` — yarim tungacha.
   */
  from: string;
  to: string;
  /**
   * Olib kelish: tizim haydovchiga OLDINDA (hali mashinaga olinmagan)
   * ko'pi bilan shuncha buyurtma beradi; biri olinishi bilan keyingisini
   * qo'shadi. Hammasini ertalab bitta haydovchiga to'kib yubormaslik uchun.
   */
  pickupAhead: number;
  /**
   * Yetkazish: bir safarga (sexdan bir yuklashga) ko'pi bilan shuncha.
   * Bu MAKSIMUM, kvota emas — haydovchi kamroq yuklashi mumkin, yuklamagani
   * navbatga qaytadi. Mashina sig'imi tizimga noma'lum, shuning uchun
   * taxmin qilinmaydi.
   */
  deliveryPerTrip: number;
}

export type StoredDispatchRules = Partial<DispatchRules>;

export const DEFAULT_DISPATCH_RULES: DispatchRules = {
  mode: 'manual',
  offersFrom: '07:00',
  from: '09:00',
  to: '19:00',
  pickupAhead: 4,
  deliveryPerTrip: 5,
};

export const DISPATCH_PICKUP_AHEAD_LIMIT = 20;
export const DISPATCH_DELIVERY_PER_TRIP_LIMIT = 30;

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function resolveDispatchRules(raw: unknown): DispatchRules {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const mode = DISPATCH_MODES.includes(r.mode as DispatchMode)
    ? (r.mode as DispatchMode)
    : DEFAULT_DISPATCH_RULES.mode;
  const from = typeof r.from === 'string' && HHMM.test(r.from) ? r.from : DEFAULT_DISPATCH_RULES.from;
  let to = typeof r.to === 'string' && HHMM.test(r.to) ? r.to : DEFAULT_DISPATCH_RULES.to;
  // Oraliq bo'sh yoki teskari bo'lsa — standart oxiri (tun bo'yi taqsimlash yo'q).
  if (visitEndMinutes(to) <= hhmmMinutes(from)) {
    to = hhmmMinutes(DEFAULT_DISPATCH_RULES.to) > hhmmMinutes(from) ? DEFAULT_DISPATCH_RULES.to : '23:59';
  }
  const rawOffers =
    typeof r.offersFrom === 'string' && HHMM.test(r.offersFrom)
      ? r.offersFrom
      : DEFAULT_DISPATCH_RULES.offersFrom;
  // Mijozga borish boshlanganda buyurtma berilmasligi ma'nosiz.
  const offersFrom = hhmmMinutes(rawOffers) > hhmmMinutes(from) ? from : rawOffers;
  // Eski `maxOpen` (bir vaqtdagi ochiq buyurtmalar) — o'rnini «oldinda»
  // egalladi: saqlangan chegara bo'lsa shu qiymat olinadi.
  const legacy = Math.round(Number(r.maxOpen));
  return {
    mode,
    offersFrom,
    from,
    to,
    pickupAhead: clampCount(
      r.pickupAhead ?? (Number.isFinite(legacy) && legacy > 0 ? legacy : undefined),
      DEFAULT_DISPATCH_RULES.pickupAhead,
      DISPATCH_PICKUP_AHEAD_LIMIT,
    ),
    deliveryPerTrip: clampCount(
      r.deliveryPerTrip,
      DEFAULT_DISPATCH_RULES.deliveryPerTrip,
      DISPATCH_DELIVERY_PER_TRIP_LIMIT,
    ),
  };
}

function clampCount(raw: unknown, fallback: number, max: number): number {
  const n = Math.round(Number(raw));
  if (raw == null || !Number.isFinite(n) || n < 1) return fallback;
  return Math.min(n, max);
}

function hhmmMinutes(v: string): number {
  const [h, m] = v.split(':').map(Number);
  return h * 60 + m;
}

/** Borish vaqti oxiri: `00:00` — kun boshi emas, yarim tun. */
function visitEndMinutes(to: string): number {
  return hhmmMinutes(to) || 24 * 60;
}

/** Hozir mijozlarga borish vaqtimi (Toshkent vaqti). */
export function isDispatchHour(rules: Pick<DispatchRules, 'from' | 'to'>, now: Date): boolean {
  const minute = tashkentMinute(now);
  return minute >= hhmmMinutes(rules.from) && minute < visitEndMinutes(rules.to);
}

/**
 * Hali buyurtma berilmaydi: reys kuni boshlangan (04:00), berish hali
 * boshlanmagan. Yarim tundan keyingi tun kechagi kunning davomi — kechki
 * buyurtmalar ishlayveradi.
 */
export function isBeforeOffers(rules: Pick<DispatchRules, 'offersFrom'>, now: Date): boolean {
  const minute = tashkentMinute(now);
  return minute >= ROUTE_DAY_START_MINUTES && minute < hhmmMinutes(rules.offersFrom);
}

function tashkentMinute(at: Date): number {
  const t = new Date(at.getTime() + 5 * 3600_000);
  return t.getUTCHours() * 60 + t.getUTCMinutes();
}

/** O'sha Toshkent kunining `HH:MM` payti. */
function atClockOf(day: Date, minutes: number): Date {
  const shifted = day.getTime() + 5 * 3600_000;
  const dayStart = shifted - (shifted % 86_400_000) - 5 * 3600_000;
  return new Date(dayStart + minutes * 60_000);
}

/** Taqsimlash uchun buyurtma vaqti (`TimeWindow` bilan bir xil shakl). */
export interface DispatchWindow {
  at: Date | null;
  end: Date | null;
  kind: 'exact' | 'range' | 'until' | 'day' | null;
}

/** Mijoz bilan aniq vaqt kelishilgan: aniq soat, oraliq yoki «… gacha». */
export function hasAgreedTime(w: DispatchWindow): boolean {
  return w.at != null && w.kind != null && w.kind !== 'day';
}

/**
 * VAQTDAN TASHQARI buyurtma: mijoz bilan borish vaqtidan tashqariga
 * kelishilgan (06:00 yoki 22:00 – 01:00). Tizim uni o'zi BERMAYDI — bunday
 * ishga rozilik kerak: haydovchi navbatdan o'zi oladi (buyurtma berish
 * boshlanishi unga to'siq emas) yoki dispetcher biriktiradi.
 */
export function isOffHoursOrder(
  w: DispatchWindow,
  rules: Pick<DispatchRules, 'from' | 'to'>,
): boolean {
  if (!hasAgreedTime(w) || w.kind === 'until' || !w.at) return false;
  const start = tashkentMinute(w.at);
  if (start < ROUTE_DAY_START_MINUTES || start >= visitEndMinutes(rules.to)) return true;
  // Oraliq borish vaqtiga tegsa — oddiy buyurtma.
  return w.end
    ? tashkentMinute(w.end) <= hhmmMinutes(rules.from)
    : start < hhmmMinutes(rules.from);
}

/** Yarim tundan keyin, reys kuni almashguncha (00:00–04:00). */
function isNightHours(at: Date): boolean {
  return tashkentMinute(at) < ROUTE_DAY_START_MINUTES;
}

/** Vaqtdan tashqari buyurtmani ishdagi haydovchilarga shuncha oldin aytamiz. */
export const OFF_HOURS_OFFER_MINUTES = 4 * 60;
/** Shuncha qolganda ham hech kim olmagan bo'lsa — dispetcherga. */
export const OFF_HOURS_ALERT_MINUTES = 2 * 60;
/** Ertalabkisi kechqurundan aytiladi: 04:00 da hech kim javob bermaydi. */
const MORNING_NOTICE_MINUTES = 24 * 60;

/** Qaysi xabar vaqti keldi. Ertalabki buyurtma oldingi ish kunida aytiladi. */
export function offHoursNoticeDue(
  w: DispatchWindow,
  rules: Pick<DispatchRules, 'from' | 'to'>,
  now: Date,
): { offer: boolean; alert: boolean } {
  if (!w.at) return { offer: false, alert: false };
  const left = (w.at.getTime() - now.getTime()) / 60_000;
  const start = tashkentMinute(w.at);
  const morning =
    start >= ROUTE_DAY_START_MINUTES &&
    start < hhmmMinutes(rules.from) &&
    left <= MORNING_NOTICE_MINUTES &&
    isDispatchHour(rules, now);
  return {
    offer: morning || left <= OFF_HOURS_OFFER_MINUTES,
    alert: morning || left <= OFF_HOURS_ALERT_MINUTES,
  };
}

/** Ertalabki vaqtdan tashqari buyurtma oldingi kechqurundan ko'rinadi. */
export function offHoursInPool(
  w: DispatchWindow,
  rules: Pick<DispatchRules, 'from' | 'to'>,
  now: Date,
): boolean {
  if (!w.at || !isOffHoursOrder(w, rules)) return false;
  return w.at.getTime() - now.getTime() <= MORNING_NOTICE_MINUTES * 60_000;
}

/** Vaqti kelishilmagan buyurtmaga bugun borish vaqti tugadi. */
export function visitHoursOver(
  w: DispatchWindow,
  rules: Pick<DispatchRules, 'to'>,
  now: Date,
): boolean {
  if (hasAgreedTime(w)) return false;
  return isNightHours(now) || now.getTime() >= atClockOf(now, visitEndMinutes(rules.to)).getTime();
}

/**
 * Reys hisobi uchun oyna: vaqti kelishilmagan buyurtma borish vaqti ichiga
 * siqiladi — erta boshlagan haydovchi mijozga undan oldin bormaydi, oxiriga
 * ulgurmasa buyurtma unga berilmaydi. Kelishilgan vaqtga TEGILMAYDI.
 */
export function visitWindow<W extends DispatchWindow>(
  w: W,
  rules: Pick<DispatchRules, 'from' | 'to'>,
  now: Date,
): W | { at: Date; end: Date; kind: 'range' } {
  if (hasAgreedTime(w)) return w;
  const close = atClockOf(now, visitEndMinutes(rules.to));
  if (isNightHours(now) || now.getTime() >= close.getTime()) return w;
  return { at: atClockOf(now, hhmmMinutes(rules.from)), end: close, kind: 'range' };
}

// ===== Haydovchi ish vaqti =====

/**
 * Oylik yoki kunlik oladigan haydovchining vaqti korxonaniki — jadval
 * bo'yicha ishlaydi. Faqat buyurtmadan haq oladigan (`none`) yoki maoshi
 * hali belgilanmagan haydovchi vaqtini o'zi tanlaydi. Qoida maoshdan o'zi
 * chiqadi: alohida belgi ikkinchi haqiqat manbai bo'lardi.
 */
export function hasFixedHours(wageType: string | null | undefined, configured: boolean): boolean {
  return configured && !!wageType && wageType !== 'none';
}

/** Oylikdagi haydovchi «Oxirgi buyurtmalar» ni ish tugashidan shuncha oldin bosa oladi. */
export const LAST_ORDERS_BEFORE_END_MINUTES = 60;

/** «Oxirgi buyurtmalar» qachondan ochiq; `null` — istalgan payt. */
export function lastOrdersFrom(shiftEnd: Date | null): Date | null {
  return shiftEnd ? new Date(shiftEnd.getTime() - LAST_ORDERS_BEFORE_END_MINUTES * 60_000) : null;
}

/**
 * Jadvalli haydovchiga shu buyurtmani tizim bera oladimi va qaysi oynada:
 * ish tugagandan keyin boshlanadigani — `null`; oxiri ish vaqtidan oshsa —
 * ish tugashiga qisiladi (ulgurmasa reys hisobi «kechikadi» deydi).
 */
export function windowWithinShift<W extends DispatchWindow>(
  w: W,
  shiftEnd: Date | null,
  now: Date,
): W | null {
  if (!shiftEnd) return w;
  if (now.getTime() >= shiftEnd.getTime()) return null;
  if (w.at && w.at.getTime() >= shiftEnd.getTime()) return null;
  if (w.end && w.end.getTime() > shiftEnd.getTime()) return { ...w, end: shiftEnd };
  return w;
}

// ===== Kim bergan =====

export const ASSIGN_SOURCES = ['manual', 'auto', 'claim'] as const;
export type AssignSource = (typeof ASSIGN_SOURCES)[number];

/**
 * Amaldagi manba: haydovchi yo'q — `null`; manba yozilmagan (eski yozuv,
 * yoki dispetcher tayinlagan joy) — `manual`. Shubhada DISPETCHERNIKI:
 * tizim ataylab qo'yilgan tayinlashni ko'chirib yubormasin.
 */
export function effectiveAssignSource(
  driverId: string | null | undefined,
  source: string | null | undefined,
): AssignSource | null {
  if (!driverId) return null;
  return ASSIGN_SOURCES.includes(source as AssignSource) ? (source as AssignSource) : 'manual';
}

// ===== Haydovchi qaytarishi =====

export const DRIVER_RETURN_REASONS = ['van_full', 'no_time', 'far', 'customer_time', 'other'] as const;
export type DriverReturnReason = (typeof DRIVER_RETURN_REASONS)[number];

/** Mijozga borildi, lekin ish bo'lmadi. Haydovchiga haq YOZILMAYDI. */
export const VISIT_FAILED_REASONS = ['no_answer', 'not_home', 'other'] as const;
export type VisitFailedReason = (typeof VISIT_FAILED_REASONS)[number];

export type RouteLeg = 'pickup' | 'delivery';

/** Buyurtmaning qaytarish/berish uchun kerakli holati. */
export interface HandBackState {
  leg: RouteLeg;
  /** Olib kelish: hali «Yo'ldaman» bosilmagan (`pending`). */
  pickupPending?: boolean;
  /** Yetkazish: rejalashtirilgan va gilam hali javonda (sexdan berish boshlanmagan). */
  deliveryOnShelf?: boolean;
  source: AssignSource | null;
}

/**
 * Nega haydovchi bu buyurtmani o'zi QAYTARA yoki BOSHQAGA BERA olmaydi:
 * - `moving` — gilam qo'lida yoki mijozga yo'l olgan (faqat dispetcher);
 * - `pinned` — dispetcher biriktirgan (dispetcherga so'rov yuboradi).
 * `null` — mumkin.
 */
export function handBackBlock(s: HandBackState): 'moving' | 'pinned' | null {
  const free = s.leg === 'pickup' ? s.pickupPending === true : s.deliveryOnShelf === true;
  if (!free) return 'moving';
  if (s.source === 'manual') return 'pinned';
  return null;
}

/** Oraliq tugashiga shundan kam qolsa qaytarilgan buyurtma jim qayta taqsimlanmaydi. */
export const DISPATCH_NEAR_DEADLINE_MINUTES = 60;

export function isNearDeadline(deadline: Date | null, now: Date): boolean {
  if (!deadline) return false;
  return deadline.getTime() - now.getTime() < DISPATCH_NEAR_DEADLINE_MINUTES * 60_000;
}

// ===== Haydovchidan haydovchiga =====

/** Berish so'rovi shuncha daqiqa javob kutadi. */
export const TRANSFER_REQUEST_TTL_MINUTES = 15;

// ===== Eng mos haydovchi =====

/** Haydovchi nega nomzod EMAS. */
export const DRIVER_SKIP_REASONS = [
  'off', // bugun ishda emas yoki ishdan ketgan
  'not_started', // ishlayapti, lekin «Ishni boshlash» ni bosmagan
  'declined', // shu buyurtmani qaytargan
  'pickup_full', // oldinda «oldinda N ta» olib kelish bor
  'trip_full', // bu safarga «ko'pi bilan M ta» yetkazish berilgan
  'van_full', // «Mashina to'la» — sexga qaytguncha olib kelish berilmaydi
  'returning', // ish kuni tugadi — sexga qaytyapti
  'last_orders', // «Oxirgi buyurtmalar» — qo'lidagilarni tugatyapti
  'shift_end', // oylikdagi haydovchi — ish vaqti ichiga sig'maydi
  'vehicle_broken', // mashinasi buzilgan
  'not_ready', // ish haqi rejasi tasdiqlanmagan / ishni boshlay olmaydi
] as const;
export type DriverSkipReason = (typeof DRIVER_SKIP_REASONS)[number];

/** Tizim nega buyurtmani hech kimga bera olmadi (`orders.dispatch_block`). */
export const DISPATCH_BLOCKS = [
  'no_driver', // bugun ishda haydovchi yo'q
  'no_location', // mijoz manzili xaritada belgilanmagan
  'late', // kimga bersa ham kechikadi
  'busy', // hammasi band (chegara, mashina to'la, qaytgan)
  'near_deadline', // haydovchi qaytardi va vaqt yaqin — dispetcher hal qiladi
  'off_hours', // vaqtdan tashqari — tizim bermaydi, haydovchi yoki dispetcher hal qiladi
  'after_hours', // vaqti kelishilmagan, bugungi borish vaqti tugadi
  'no_route', // yo'l xizmati javob bermadi — taxminiy masofa bilan berilmaydi
] as const;
export type DispatchBlock = (typeof DISPATCH_BLOCKS)[number];

export interface DriverOption {
  driverId: string;
  /** `null` — nomzod; aks holda nega emas. */
  skip: DriverSkipReason | null;
  /** Hozirgi ochiq buyurtmalari. */
  open: number;
  /** Bugun bajargani — ish haqi buyurtmadan bo'lgani uchun adolat. */
  doneToday?: number;
  /** Reysiga qo'shilsa: qo'shimcha vaqt va yo'l; `null` — hisoblab bo'lmadi. */
  extraMinutes: number | null;
  extraKm: number | null;
  /** Shu buyurtma tufayli YANGI kechikadigan mijozlar (o'zi ham) va daqiqalari. */
  newLate: number;
  newLateMinutes: number;
  /**
   * Yo'l xizmati javob bermadi — raqamlar to'g'ri chiziq taxmini. Tavsiyada
   * «≈» bilan ko'rsatiladi, avtomatik taqsimlash esa bunga tayanib BERMAYDI.
   */
  approx?: boolean;
}

/** Ish yuki — har ochiq buyurtma shuncha «qo'shimcha daqiqa» deb tortiladi. */
export const LOAD_WEIGHT_MINUTES = 8;
/**
 * Bugun bajargan har buyurtma shuncha daqiqa: yo'l deyarli teng bo'lganda
 * kam ishlagan oldin oladi. Kichik ataylab — mijozga yaqini baribir ustun.
 */
export const DONE_WEIGHT_MINUTES = 2;

/**
 * Ball (kichigi yaxshi): qo'shimcha haydash + ish yuki + allaqachon
 * kechikayotgan mijozlarning QO'SHIMCHA kechikishi — yangi kechikadigan
 * bo'lmasa ham, boshqalarni yana 50 daqiqa kechiktirish arzon emas.
 */
export function dispatchScore(
  o: Pick<DriverOption, 'extraMinutes' | 'open'> &
    Partial<Pick<DriverOption, 'newLateMinutes' | 'doneToday'>>,
): number {
  return (
    (o.extraMinutes ?? 0) +
    o.open * LOAD_WEIGHT_MINUTES +
    (o.newLateMinutes ?? 0) +
    (o.doneToday ?? 0) * DONE_WEIGHT_MINUTES
  );
}

/**
 * Tavsiya tartibi: nomzodlar avval (kechiktirmaydiganlari, so'ng ball —
 * qo'shimcha vaqt + ish yuki), keyin nomzod emaslar. Bir xil ballda —
 * ochig'i kamroq, keyin yo'li qisqaroq.
 */
export function rankDriverOptions(options: DriverOption[]): DriverOption[] {
  return [...options].sort((a, b) => {
    if (!!a.skip !== !!b.skip) return a.skip ? 1 : -1;
    if (a.newLate !== b.newLate) return a.newLate - b.newLate;
    const sa = dispatchScore(a);
    const sb = dispatchScore(b);
    if (sa !== sb) return sa - sb;
    if (a.open !== b.open) return a.open - b.open;
    return (a.extraKm ?? Infinity) - (b.extraKm ?? Infinity);
  });
}

/**
 * Olib kelishni yetkazish yo‘liga yopishtirish: qo‘shimcha haydash shu
 * daqiqadan oshsa — «yo‘ldagi» emas, alohida reys. Bringg/Onfleet dagi
 * «insert if low detour» bilan bir xil maqsad.
 */
export const ON_ROUTE_PICKUP_DETOUR_MINUTES = 12;

/**
 * Haydovchining yetkazish safari (yuklanmoqda / mashinada / yo‘lda) bor va
 * olib kelishni qo‘shish kechiktirmaydi va ±N daqiqadan oshmaydi.
 */
export function onRoutePickupFit(
  o: Pick<DriverOption, 'skip' | 'newLate' | 'extraMinutes'>,
  onDeliveryTrip: boolean,
  maxDetour: number = ON_ROUTE_PICKUP_DETOUR_MINUTES,
): boolean {
  if (!onDeliveryTrip || o.skip) return false;
  if (o.newLate > 0 || o.extraMinutes == null) return false;
  return o.extraMinutes <= maxDetour;
}

/**
 * Avtomatik taqsimlash qarori: kechiktirmaydigan eng mos nomzod. Hech kim
 * bo'lmasa — nega (`DispatchBlock`), buyurtma navbatda qoladi va
 * dispetcher ko'radi. Xaritasiz manzilda yo'l hisoblanmaydi — tizim
 * TAXMIN qilib bermaydi.
 *
 * Olib kelishda `preferOnRoute` berilsa: yetkazish yo‘lidagi haydovchi
 * ±N daqiqada olsagina USTUVOR — bo‘sh haydovchiga uzoqdan «ertalab 4 ta»
 * berib yo‘lni bo‘sh qoldirmaslik.
 */
export function pickDriver(
  options: DriverOption[],
  hasLocation: boolean,
  preferOnRoute?: ReadonlySet<string>,
): { driverId: string } | { block: DispatchBlock } {
  const eligible = options.filter((o) => !o.skip);
  if (eligible.length === 0) {
    const anyWorking = options.some((o) => o.skip !== 'off' && o.skip !== 'not_ready');
    return { block: anyWorking ? 'busy' : 'no_driver' };
  }
  if (!hasLocation) return { block: 'no_location' };
  const fits = eligible.filter((o) => o.newLate === 0 && o.extraMinutes != null);
  if (fits.length === 0) return { block: 'late' };
  // Taxminiy yo'l (xizmat javob bermadi) bilan «kechikmaydi» degan hukm
  // ishonchsiz — tizim o'zi bermaydi, buyurtma dispetcherga qoladi.
  const sure = fits.filter((o) => !o.approx);
  if (sure.length === 0) return { block: 'no_route' };
  if (preferOnRoute?.size) {
    const onRoute = sure.filter((o) => onRoutePickupFit(o, preferOnRoute.has(o.driverId)));
    if (onRoute.length) return { driverId: rankDriverOptions(onRoute)[0].driverId };
  }
  return { driverId: rankDriverOptions(sure)[0].driverId };
}

/**
 * Taxminiy nuqtali olib kelish: yo'l daqiqasi ishonchsiz (nuqta ko'chaning
 * o'rtasida bo'lishi mumkin), shuning uchun haydovchi ISH YUKI bo'yicha
 * tanlanadi — kamroq ochig'i, so'ng bugun kamroq bajargani. Reysga daqiqa
 * bilan qo'shilmaydi (`DriverRouteService.todayStops` → `loose`).
 */
export function pickLooseDriver(
  options: DriverOption[],
): { driverId: string } | { block: DispatchBlock } {
  const eligible = options.filter((o) => !o.skip);
  if (eligible.length === 0) {
    const anyWorking = options.some((o) => o.skip !== 'off' && o.skip !== 'not_ready');
    return { block: anyWorking ? 'busy' : 'no_driver' };
  }
  const best = [...eligible].sort(
    (a, b) =>
      a.open - b.open ||
      (a.doneToday ?? 0) - (b.doneToday ?? 0) ||
      a.driverId.localeCompare(b.driverId),
  )[0];
  return { driverId: best.driverId };
}

// ===== Tik navbati =====

/**
 * Bir tikda yo'l hisobi cheklangan (og'ir), shuning uchun navbat TARTIBI
 * muhim: hali tekshirilmagan buyurtmalar avval (ish tartibida), tizim bera
 * olmaganlari keyin — eng avval tekshirilgani birinchi. Aks holda berib
 * bo'lmaydigan (xaritasiz, kechikadigan) buyurtmalar navbat boshini egallab,
 * ortidagi oddiy buyurtmalar hech qachon ko'rilmasdi.
 */
export function sweepOrder<T extends { block: string | null; checkedAt: Date | null }>(
  pool: T[],
): T[] {
  const fresh = pool.filter((c) => !c.block);
  const blocked = pool
    .filter((c) => !!c.block)
    .sort((a, b) => (a.checkedAt?.getTime() ?? 0) - (b.checkedAt?.getTime() ?? 0));
  return [...fresh, ...blocked];
}

/** Tizim bera olmagan buyurtma yo'l hisobi bilan shuncha daqiqada bir marta qayta ko'riladi. */
export const DISPATCH_RECHECK_MINUTES = 3;

/**
 * Bloklangan buyurtmani bu tikda QAYTA hisoblash kerakmi. Har daqiqalik tik
 * ilgari har bloklangan buyurtmaga har daqiqa yo'l matritsasini so'rardi —
 * xaritasiz, kechikadigan buyurtma kun bo'yi bekorga hisoblanardi. Endi u
 * oxirgi tekshiruvdan `DISPATCH_RECHECK_MINUTES` o'tgachgina; yangi
 * (bloksiz) buyurtma doim darhol. Narxi: yangi haydovchi ishga chiqsa
 * bloklangan buyurtma unga ko'pi bilan shuncha kechikib beriladi.
 */
export function recheckDue(
  cand: { block: string | null; checkedAt: Date | null },
  now: Date,
): boolean {
  if (!cand.block || !cand.checkedAt) return true;
  return now.getTime() - cand.checkedAt.getTime() >= DISPATCH_RECHECK_MINUTES * 60_000;
}

// ===== Ishda yo'q haydovchidan qaytarib olish =====

/**
 * Tizim shu buyurtmani haydovchidan navbatga qaytaradimi:
 * - ishni tugatgan («ketdi») — ha;
 * - ish kunini boshlagan — yo'q;
 * - ishi boshlanishidan beri kutish vaqti o'tmagan — yo'q («hali kelmagan»);
 * - buyurtmani O'ZI olgan va vaqtini o'zi tanlaydigan (faqat buyurtmadan haq
 *   oladigan) haydovchi — yo'q: u qachon chiqishini o'zi hal qiladi,
 *   kechiksa taxtada kechikkan buyurtma bo'lib ko'rinadi.
 * Dispetcher biriktirgani bu yerga kelmaydi (`handBackBlock`).
 */
export function reclaimDue(input: {
  left: boolean;
  onDuty: boolean;
  source: AssignSource | null;
  fixedHours: boolean;
  now: Date;
  /** Shu paytdan «kelmadi» sanaladi (ish boshlanishi + kutish). */
  absentFrom: Date;
}): boolean {
  if (input.left) return true;
  if (input.onDuty) return false;
  if (input.now.getTime() < input.absentFrom.getTime()) return false;
  if (input.source === 'claim' && !input.fixedHours) return false;
  return true;
}

// ===== Haydovchi yuki — avtomatik taqsimlash chegaralari =====

/** Haydovchining hozirgi ishi tur bo'yicha. */
export interface DriverLoad {
  /** Olib kelish: tayinlangan, hali mashinaga olinmagan. */
  pickupsAhead: number;
  /** Yetkazish: tayinlangan, gilami hali sexda (yuklanmagan). */
  deliveriesHeld: number;
}

/**
 * Tizim bu haydovchiga shu turdagi buyurtmani yana bera oladimi. Faqat
 * AVTOMATIK taqsimlashda — dispetcher ataylab ko'proq bera oladi.
 *
 * Yetkazishdagi «bir safarga M ta» — ish chegarasi (bron to‘ldirish),
 * mashina sig‘imi EMAS: haydovchi «Mashina to‘ldi» / «Olib kelishga
 * ketaman» desaguncha yoki hammasi yuklanguncha yangi partiya
 * qo‘shilmaydi (`loadingBatch` — avvalgi tikdan qolgan yuk).
 */
export function capacitySkip(
  leg: RouteLeg,
  load: DriverLoad,
  rules: Pick<DispatchRules, 'pickupAhead' | 'deliveryPerTrip'>,
): 'pickup_full' | 'trip_full' | null {
  if (leg === 'pickup') return load.pickupsAhead >= rules.pickupAhead ? 'pickup_full' : null;
  return load.deliveriesHeld >= rules.deliveryPerTrip ? 'trip_full' : null;
}

/**
 * Sexda hali yuklanmagan yetkazishi bor — partiyasi bronlangan, keyingi
 * tikda yangi yetkazish qo‘shilmaydi. Birinchi tikda 0 dan `deliveryPerTrip`
 * gacha to‘ldiriladi (`bumpLoad`); bu belgi faqat bazadagi holatdan.
 */
export function loadingBatch(load: Pick<DriverLoad, 'deliveriesHeld'>): boolean {
  return load.deliveriesHeld > 0;
}

/**
 * Soft limmit — avto bermas edi, lekin dispetcher ogohlantirib biriktirishi
 * mumkin (`suggestions.atLimit`). Hard skip emas.
 */
export function suggestionAtLimit(
  leg: RouteLeg,
  load: DriverLoad,
  rules: Pick<DispatchRules, 'pickupAhead' | 'deliveryPerTrip'>,
): boolean {
  return !!capacitySkip(leg, load, rules) || (leg === 'delivery' && loadingBatch(load));
}

/**
 * Sexdan yuklash tugagani shuncha daqiqa o'tgach hisoblanadi — haydovchi
 * buyurtmalarni birin-ketin topshirib oladi, oradagi daqiqalar «tashlab
 * ketdi» emas.
 */
export const DISPATCH_LOAD_GRACE_MINUTES = 10;

/**
 * Tizim bergan yetkazish yuklanmay QOLDI: shu buyurtma berilgandan KEYIN
 * haydovchi sexdan boshqa buyurtmalarni olib ketgan (yuklash bo'ldi) va
 * shundan beri `DISPATCH_LOAD_GRACE_MINUTES` o'tdi, bu esa hamon javonda.
 * Mashina to'lgan yoki haydovchi ataylab kamroq olgan — ikkalasida ham
 * buyurtma navbatga qaytadi va boshqaga beriladi.
 */
export function leftAtWorkshop(
  assignedAt: Date | null,
  lastLoadAt: Date | null,
  now: Date,
): boolean {
  if (!assignedAt || !lastLoadAt) return false;
  if (lastLoadAt.getTime() <= assignedAt.getTime()) return false;
  return now.getTime() - lastLoadAt.getTime() >= DISPATCH_LOAD_GRACE_MINUTES * 60_000;
}

/** Yangi kelgan haydovchiga o'tkazish shundan katta yutuqda (daqiqa ball). */
export const DISPATCH_REBALANCE_MARGIN_MINUTES = 15;

/**
 * Tizim bergan, hali yuklanmagan yetkazishni boshqa haydovchiga o'tkazish
 * arziydimi: yangi nomzod kechiktirmaydi va balli sezilarli yaxshi. Kichik
 * farqda ko'chirilmaydi — haydovchilarga «sizdan olindi / sizga berildi»
 * xabari yog'ilib ketardi.
 */
export function rebalanceWorth(holder: DriverOption | undefined, best: DriverOption): boolean {
  if (best.skip || best.newLate > 0 || best.extraMinutes == null) return false;
  if (!holder || holder.skip) return true;
  if (holder.newLate > best.newLate) return true;
  return dispatchScore(holder) - dispatchScore(best) >= DISPATCH_REBALANCE_MARGIN_MINUTES;
}
