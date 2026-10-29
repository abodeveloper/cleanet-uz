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

export const DISPATCH_MODES = ['manual', 'suggest', 'auto'] as const;
export type DispatchMode = (typeof DISPATCH_MODES)[number];

export interface DispatchRules {
  mode: DispatchMode;
  /** Avtomatik taqsimlash shu oraliqda ishlaydi (Toshkent, `HH:MM`). */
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
  if (hhmmMinutes(to) <= hhmmMinutes(from)) {
    to = hhmmMinutes(DEFAULT_DISPATCH_RULES.to) > hhmmMinutes(from) ? DEFAULT_DISPATCH_RULES.to : '23:59';
  }
  // Eski `maxOpen` (bir vaqtdagi ochiq buyurtmalar) — o'rnini «oldinda»
  // egalladi: saqlangan chegara bo'lsa shu qiymat olinadi.
  const legacy = Math.round(Number(r.maxOpen));
  return {
    mode,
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

/** Hozir avtomatik taqsimlash oralig'idami (Toshkent vaqti). */
export function isDispatchHour(rules: DispatchRules, now: Date): boolean {
  const t = new Date(now.getTime() + 5 * 3600_000);
  const minute = t.getUTCHours() * 60 + t.getUTCMinutes();
  return minute >= hhmmMinutes(rules.from) && minute < hhmmMinutes(rules.to);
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
] as const;
export type DispatchBlock = (typeof DISPATCH_BLOCKS)[number];

export interface DriverOption {
  driverId: string;
  /** `null` — nomzod; aks holda nega emas. */
  skip: DriverSkipReason | null;
  /** Hozirgi ochiq buyurtmalari. */
  open: number;
  /** Reysiga qo'shilsa: qo'shimcha vaqt va yo'l; `null` — hisoblab bo'lmadi. */
  extraMinutes: number | null;
  extraKm: number | null;
  /** Shu buyurtma tufayli YANGI kechikadigan mijozlar (o'zi ham) va daqiqalari. */
  newLate: number;
  newLateMinutes: number;
}

/** Ish yuki — har ochiq buyurtma shuncha «qo'shimcha daqiqa» deb tortiladi. */
export const LOAD_WEIGHT_MINUTES = 8;

/**
 * Ball (kichigi yaxshi): qo'shimcha haydash + ish yuki + allaqachon
 * kechikayotgan mijozlarning QO'SHIMCHA kechikishi — yangi kechikadigan
 * bo'lmasa ham, boshqalarni yana 50 daqiqa kechiktirish arzon emas.
 */
export function dispatchScore(
  o: Pick<DriverOption, 'extraMinutes' | 'open'> & Partial<Pick<DriverOption, 'newLateMinutes'>>,
): number {
  return (o.extraMinutes ?? 0) + o.open * LOAD_WEIGHT_MINUTES + (o.newLateMinutes ?? 0);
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
 * Avtomatik taqsimlash qarori: kechiktirmaydigan eng mos nomzod. Hech kim
 * bo'lmasa — nega (`DispatchBlock`), buyurtma navbatda qoladi va
 * dispetcher ko'radi. Xaritasiz manzilda yo'l hisoblanmaydi — tizim
 * TAXMIN qilib bermaydi.
 */
export function pickDriver(
  options: DriverOption[],
  hasLocation: boolean,
): { driverId: string } | { block: DispatchBlock } {
  const eligible = options.filter((o) => !o.skip);
  if (eligible.length === 0) {
    const anyWorking = options.some((o) => o.skip !== 'off' && o.skip !== 'not_ready');
    return { block: anyWorking ? 'busy' : 'no_driver' };
  }
  if (!hasLocation) return { block: 'no_location' };
  const fits = eligible.filter((o) => o.newLate === 0 && o.extraMinutes != null);
  if (fits.length === 0) return { block: 'late' };
  return { driverId: rankDriverOptions(fits)[0].driverId };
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
