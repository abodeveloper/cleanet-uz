/**
 * Mashina ↔ haydovchi — sof qoidalar (Nest'siz, test qilinadi).
 *
 * Ilgari haydovchi istalgan mashinani, istalgan joydan «meniki» qila olardi
 * va band mashinani egasini SO'RAMASDAN tortib olardi; rahbar esa sababsiz,
 * yo'ldagi gilam bilan ketayotgan haydovchidan ham olardi. Endi
 * (foydalanuvchi bilan kelishilgan, Samsara / Wialon / Fleetio naqshi):
 * - haydovchi o'zi OLADI faqat mashina bo'sh (yoki o'ziniki) bo'lsa, u
 *   «begona» bo'lmasa (doimiy haydovchisi boshqa odam) va u MASHINA YONIDA
 *   bo'lsa (telefon joyi tracker nuqtasidan `presenceRadiusM` ichida);
 * - qolgan hollarda — SO'ROV: hozirgi haydovchi, doimiy haydovchi yoki
 *   mashinalarni boshqaradigan odam tasdiqlaydi; shungacha mashina joyida;
 * - rahbar almashtirsa SABAB majburiy, yo'ldagi buyurtmasi bor haydovchidan
 *   olish — alohida tasdiq bilan (gilam mashinada qolib ketmasin);
 * - haydovchining O'ZI ham yo'ldagi buyurtma bilan mashinasini topshira
 *   yoki boshqasiga o'ta olmaydi (`leaveBlock`) — gilam mashinada qoladi;
 * - jim qolgan trackerning eski nuqtasi «mashina shu yerda» isboti emas
 *   (`trackerIsStale`) — qarorni odam beradi;
 * - har olish va topshirishning joyi navbat qatorida qoladi (iz).
 */
import { distanceM } from './order-visit-rules';

export type AssignmentSource = 'self' | 'request' | 'manager';

/** Telefon shundan noaniq bo'lsa joy «aniqlanmadi» (Wi-Fi/antenna taxmini). */
export const PRESENCE_MAX_ACCURACY_M = 200;
/** Telefon xatoligining ko'pi bilan shunchasi haydovchi foydasiga (davomat bilan bir xil fikr). */
export const PRESENCE_ACCURACY_CREDIT_M = 100;
export const ASSIGN_REASON_MIN = 3;
export const ASSIGN_REASON_MAX = 200;

/**
 * Tracker shuncha vaqtdan beri oflayn bo'lsa — uning oxirgi nuqtasi eskirgan.
 * Onlayn tracker turgan mashinada kam yuboradi va bu normal (mashina
 * qimirlamagan) — shuning uchun mezon nuqta yoshi emas, tracker ALOQASI.
 */
export const TRACKER_STALE_OFFLINE_MS = 30 * 60_000;
/** Oflayn hodisasi kelmasa ham: shuncha vaqt umuman xabar yo'q — eskirgan. */
export const TRACKER_STALE_SILENT_MS = 3 * 60 * 60_000;

/**
 * Trackerning oxirgi joyi «mashina shu yerda» deb ishonsa bo'ladimi. Ilgari
 * kecha kelgan nuqta bilan ham solishtirilardi: tracker o'chirilib mashina
 * boshqa joyga haydalgan bo'lsa, eski joy yonidagi odam uni «yonida» olardi.
 */
export function trackerIsStale(
  t: {
    offlineSince: Date | null;
    lastMessageAt: Date | null;
    lastFixAt: Date | null;
  },
  now: Date,
): boolean {
  if (
    t.offlineSince &&
    now.getTime() - t.offlineSince.getTime() > TRACKER_STALE_OFFLINE_MS
  )
    return true;
  const last = t.lastMessageAt ?? t.lastFixAt;
  return !last || now.getTime() - last.getTime() > TRACKER_STALE_SILENT_MS;
}

export type PresenceStatus = 'ok' | 'far' | 'unknown' | 'skipped' | 'stale';

export interface PresenceResult {
  status: PresenceStatus;
  /** `ok` / `far` da — telefondan mashinagacha, metr. */
  distanceM: number | null;
}

/**
 * Haydovchi mashina yonidami. Tekshirib bo'lmasa (`skipped`) — o'chirilgan
 * sozlama, trackersiz mashina yoki tracker hali joy yubormagan: solishtirish
 * uchun nuqta yo'q, haydovchini to'xtatish adolatsiz bo'lardi. Telefon joyi
 * yo'q yoki juda noaniq — `unknown` (o'zi ololmaydi, so'rov yuboradi).
 * Tracker jim (`stale`) — uning nuqtasi isbot emas, so'rov yuboriladi.
 */
export function presenceCheck(input: {
  radiusM: number;
  vehicle: { lat: number; lng: number; stale?: boolean } | null;
  driver: { lat: number; lng: number; accuracy: number | null } | null;
}): PresenceResult {
  if (input.radiusM <= 0 || !input.vehicle)
    return { status: 'skipped', distanceM: null };
  if (input.vehicle.stale) return { status: 'stale', distanceM: null };
  const d = input.driver;
  if (!d || (d.accuracy != null && d.accuracy > PRESENCE_MAX_ACCURACY_M)) {
    return { status: 'unknown', distanceM: null };
  }
  const distance = Math.round(distanceM(d, input.vehicle));
  const credit = Math.min(d.accuracy ?? 0, PRESENCE_ACCURACY_CREDIT_M);
  return {
    status: distance - credit <= input.radiusM ? 'ok' : 'far',
    distanceM: distance,
  };
}

/** Nega o'zi ololmaydi — ekran shu kod bilan aniq sababni aytadi. */
export type PickBlock =
  | 'broken'
  | 'occupied'
  | 'foreign'
  | 'far'
  | 'noLocation'
  | 'trackerStale'
  | 'roadOrders';

/**
 * Haydovchi mashinani o'zi oladimi yoki so'rov kerakmi. Sabablar tartibi
 * — ekranda eng muhimi birinchi: band (egasi bor) → begona → joy.
 */
export function pickDecision(input: {
  requesterId: string;
  holderId: string | null;
  defaultDriverId: string | null;
  presence: PresenceStatus;
  /** Buzilgan mashinani egasi ham, yonidagi odam ham olmaydi. */
  broken?: boolean;
}): { take: true } | { take: false; block: PickBlock } {
  const { requesterId, holderId, defaultDriverId, presence } = input;
  if (input.broken) return { take: false, block: 'broken' };
  if (holderId && holderId !== requesterId)
    return { take: false, block: 'occupied' };
  if (defaultDriverId && defaultDriverId !== requesterId)
    return { take: false, block: 'foreign' };
  if (presence === 'far') return { take: false, block: 'far' };
  if (presence === 'unknown') return { take: false, block: 'noLocation' };
  if (presence === 'stale') return { take: false, block: 'trackerStale' };
  return { take: true };
}

/**
 * Haydovchi hozirgi mashinasini qoldirib keta oladimi («Topshirish»,
 * «Mashinasiz» yoki boshqa mashinaga o'tish). Yo'ldagi buyurtma bo'lsa —
 * YO'Q: gilam shu mashinada, u topshirilsa buyurtma «mashinasiz» qolar va
 * keyingi odam yuklangan mashinani bo'sh deb olardi. Chiqish yo'li —
 * buyurtmani yakunlash yoki rahbar almashtirishi (u alohida tasdiqlaydi).
 * Davomatdagi «Ishdan ketdim» bu qoidaga bo'ysunmaydi — u ishni to'xtatmaydi.
 * BUZILGAN mashina to'smaydi: gilamlarni haydovchi yangi mashinaga o'zi
 * o'tkazib oladi, aks holda yo'lda qolgan odam boshqa mashina ola olmasdi.
 */
export function leaveBlock(input: {
  holdsVehicle: boolean;
  roadOrders: number;
  broken?: boolean;
}): 'roadOrders' | null {
  return input.holdsVehicle && input.roadOrders > 0 && !input.broken
    ? 'roadOrders'
    : null;
}

/**
 * Topshirish joyi bazaga nisbatan. `awayM` — eng yaqin baza chegarasidan
 * masofa (0 = baza ichida), `null` — joy yoki baza yo'q (hukm yo'q).
 * Bazadan tashqarida topshirish rahbarga xabar beradi — «kechasi
 * haydovchida qoladi» mashinadan tashqari (u uyda qolishi kutilgan).
 */
export function releasedAway(input: {
  awayM: number | null;
  keepsOvernight: boolean;
}): boolean {
  return !input.keepsOvernight && input.awayM != null && input.awayM > 0;
}

/**
 * So'rovni kim tasdiqlay oladi: hozirgi haydovchi (o'z qo'li bilan beradi),
 * doimiy haydovchi (mashina «uniki») va mashinalarni boshqaradiganlar. So'ragan
 * odamning o'zi — hech qachon.
 */
export function requestApprovers(input: {
  requesterId: string;
  holderId: string | null;
  defaultDriverId: string | null;
  managerIds: string[];
}): { doers: string[]; managers: string[] } {
  const doers = [input.holderId, input.defaultDriverId].filter(
    (id): id is string => Boolean(id) && id !== input.requesterId,
  );
  const managers = input.managerIds.filter(
    (id) => id !== input.requesterId && !doers.includes(id),
  );
  return { doers: [...new Set(doers)], managers };
}

/**
 * Qaror berish huquqi QAROR paytida qayta tekshiriladi: so'rovdan keyin
 * mashina boshqa odamga o'tgan bo'lishi mumkin — eski haydovchi endi
 * «berdim» deya olmaydi.
 */
export function canDecideRequest(input: {
  userId: string;
  isManager: boolean;
  requesterId: string;
  holderId: string | null;
  defaultDriverId: string | null;
}): boolean {
  if (input.userId === input.requesterId) return false;
  if (input.isManager) return true;
  return (
    input.userId === input.holderId || input.userId === input.defaultDriverId
  );
}

/** Rahbar almashtirishi: sabab va yo'ldagi buyurtma. `null` — ruxsat. */
export function managerAssignBlock(input: {
  reason: string | null | undefined;
  displacedRoadOrders: number;
  confirmRoadOrders: boolean;
}): 'reason' | 'roadOrders' | null {
  const reason = (input.reason ?? '').trim();
  if (reason.length < ASSIGN_REASON_MIN) return 'reason';
  if (input.displacedRoadOrders > 0 && !input.confirmRoadOrders)
    return 'roadOrders';
  return null;
}

/**
 * Kun oxirida / «Ishdan ketdim» da navbat yopiladimi. «Kechasi haydovchida
 * qoladi» mashinada — YO'Q: haydovchi uni uyiga olib ketadi va ertalab
 * o'sha yerdan ish boshlaydi; navbat yopilsa kechki yurish «haydovchisiz»
 * bo'lib, ertalab esa hech kim so'ramasdan mashina «bo'sh» ko'rinardi.
 */
export function closesAtDayEnd(vehicle: { keepsOvernight: boolean }): boolean {
  return !vehicle.keepsOvernight;
}
