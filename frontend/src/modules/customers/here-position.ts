/**
 * «Shu yerda turibman» — haydovchi mijoz eshigida turib joyni belgilaydi.
 * Ikki manba bor va ikkalasi ham doim ishonchli EMAS:
 *
 * - telefon — eshik oldida, tashqarida ±5–20 m; bino ichida ±100–500 m;
 * - mashina trackeri — GPS aniq, lekin MASHINA turgan joyni beradi: mahalla
 *   ko'chasi tor bo'lsa mashina katta yo'lda qoladi, haydovchi piyoda yuradi.
 *   Tracker IXTIYORIY: mashinada bo'lmasligi, jim bo'lishi yoki haydovchi
 *   mashinasiz bo'lishi mumkin — server faqat yangi va TURGAN mashina
 *   nuqtasini beradi, aks holda `null`.
 *
 * Shuning uchun: aniq telefon yutadi; telefon noaniq yoki yo'q bo'lsa —
 * tracker (telefon ko'rsatgan joyga to'g'ri kelsa); faqat noaniq telefon —
 * ogohlantirish bilan. Web va mobil ulashadi (UI import qilinmaydi).
 */

export type PhoneFix = { lat: number; lng: number; accuracy: number | null };
export type TrackerFix = { lat: number; lng: number };

/** Telefon shundan aniq bo'lsa — eshik oldida, trackerdan yaxshi. */
export const PHONE_GOOD_M = 30;
/** Bundan yomon telefon joyi — haydovchiga ogohlantirish. */
export const PHONE_POOR_M = 50;
/** Tracker telefon doirasidan shuncha uzoq bo'lsa — mashina boshqa joyda. */
export const TRACKER_SLACK_M = 100;

export type HerePick =
  | { source: 'phone'; lat: number; lng: number; accuracy: number | null; poor: boolean }
  | { source: 'tracker'; lat: number; lng: number; accuracy: null; poor: false };

function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function pickHerePosition(
  phone: PhoneFix | null,
  tracker: TrackerFix | null,
): HerePick | null {
  const phoneGood = phone && phone.accuracy != null && phone.accuracy <= PHONE_GOOD_M;
  if (phone && phoneGood) return { source: 'phone', ...phone, poor: false };
  if (tracker) {
    // Telefon noaniq bo'lsa ham u «taxminan qayerda»ligini aytadi: mashina
    // undan juda uzoq bo'lsa — haydovchi mashinadan uzoqlashgan.
    const fits =
      !phone ||
      phone.accuracy == null ||
      distanceM(phone, tracker) <= phone.accuracy + TRACKER_SLACK_M;
    if (fits) return { source: 'tracker', ...tracker, accuracy: null, poor: false };
  }
  if (phone) {
    return {
      source: 'phone',
      ...phone,
      poor: phone.accuracy == null || phone.accuracy > PHONE_POOR_M,
    };
  }
  return null;
}

/**
 * Joy olinmaganda haydovchiga NIMA qilish kerakligi. Brauzer telefon
 * sozlamasini o'zi ocha olmaydi — shuning uchun aniq qadamlar aytiladi va
 * joylashuv yoqilishi bilan ekran o'zi qayta urinadi.
 */
export type LocationBlock = 'off' | 'denied' | 'insecure' | 'unsupported';
export type PhonePlatform = 'android' | 'ios' | 'other';

export function locationBlockOf(input: {
  errorCode: string;
  secure: boolean;
}): LocationBlock {
  if (!input.secure) return 'insecure';
  if (input.errorCode === 'denied') return 'denied';
  if (input.errorCode === 'unsupported') return 'unsupported';
  // `unavailable` / `timeout` — odatda telefonda joylashuv (GPS) o'chiq.
  return 'off';
}

export function phonePlatformOf(userAgent: string): PhonePlatform {
  if (/android/i.test(userAgent)) return 'android';
  if (/iphone|ipad|ipod/i.test(userAgent)) return 'ios';
  return 'other';
}
