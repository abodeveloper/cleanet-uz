import type { RouteLeg } from '../driver-tracking/routing-rules';

/** Joy 15 daqiqadan eski bo‘lsa taxmin yolg‘on bo‘ladi — yubormaymiz. */
export const CUSTOMER_ETA_FIX_MAX_AGE_MS = 15 * 60_000;

/**
 * Oldingi manzilda topshirish/kutish — yo‘l matritsasida yo‘q.
 * Taxmin: o‘rtacha 10 daqiqa (gilam tushirish + to‘lov).
 */
export const DELIVERY_STOP_DWELL_MINUTES = 10;

/**
 * Olib kelish / joyida — reys tartibi yo‘q; bir nechta ochiq manzilda
 * to‘g‘ridan-to‘g‘ri «qoldi» yolg‘on. Yetkazishda zanjir
 * (`accumulateDeliveryEta`) ishlatiladi.
 */
export function canPromiseDirectEta(otherOpenStops: number): boolean {
  return otherOpenStops <= 0;
}

/**
 * Haydovchi → 1-manzil → … → shu mijoz. `legs` — ketma-ket yo‘l bo‘laklari
 * (uzunligi = manzil indeksi + 1). Oldingi manzillarga dwell qo‘shiladi.
 */
export function accumulateDeliveryEta(
  legs: RouteLeg[],
  dwellMinutesPerPriorStop: number = DELIVERY_STOP_DWELL_MINUTES,
): RouteLeg | null {
  if (legs.length === 0) return null;
  let km = 0;
  let minutes = 0;
  let approx = false;
  for (const leg of legs) {
    km += leg.km;
    minutes += leg.minutes;
    if (leg.approx) approx = true;
  }
  const priors = legs.length - 1;
  minutes += priors * dwellMinutesPerPriorStop;
  return {
    km: Math.round(km * 10) / 10,
    minutes: Math.max(1, Math.round(minutes)),
    approx: approx || priors > 0,
  };
}

/** Mijoz kartasida «≈ 3,9 km · 7 daqiqa». */
export function formatCustomerEtaValue(
  leg: RouteLeg,
  locale: 'uz' | 'ru' | 'en',
): string {
  const km = locale === 'en' ? String(leg.km) : String(leg.km).replace('.', ',');
  const time =
    locale === 'ru'
      ? customerEtaDurationRu(leg.minutes)
      : locale === 'en'
        ? customerEtaDurationEn(leg.minutes)
        : customerEtaDurationUz(leg.minutes);
  const body = `${km} km · ${time}`;
  return leg.approx ? `≈ ${body}` : body;
}

export function customerEtaDurationEn(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `${h} h ${rem} min` : `${h} h`;
}

export function customerEtaDurationUz(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return `${m} daqiqa`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem === 0 ? `${h} soat` : `${h} soat ${rem} daqiqa`;
}

export function customerEtaDurationRu(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return `${m} мин`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem === 0 ? `${h} ч` : `${h} ч ${rem} мин`;
}

/** Yo‘lga chiqqan xabarga qo‘shiladigan fakt juftligi (yorliq + qiymat). */
export function customerEtaFactPair(
  leg: RouteLeg,
  locale: 'uz' | 'ru',
): readonly [string, string] {
  // «ETA» deyilmaydi — mijoz uchun oddiy so‘z.
  const label = locale === 'ru' ? 'Примерно осталось' : 'Taxminan qoldi';
  return [label, formatCustomerEtaValue(leg, locale)];
}

export function parseCustomerCoord(
  lat: string | number | null | undefined,
  lng: string | number | null | undefined,
): { lat: number; lng: number } | null {
  // `Number(null) === 0` — bo‘sh maydonni 0° deb o‘qimaslik.
  if (lat == null || lng == null || lat === '' || lng === '') return null;
  const a = Number(lat);
  const b = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (a < -90 || a > 90 || b < -180 || b > 180) return null;
  if (a === 0 && b === 0) return null;
  return { lat: a, lng: b };
}
