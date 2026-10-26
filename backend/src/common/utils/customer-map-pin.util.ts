/**
 * Mijoz xarita nuqtasi — haydovchi uyida amal (mashinaga olish / yetkazib
 * berish) dan OLDIN majburiy. Matn manzil yetmaydi: navigatsiya va
 * «Taxminan qoldi» pin talab qiladi.
 */

export const CUSTOMER_MAP_PIN_REQUIRED =
  'Avval mijoz manzilini xaritada belgilang — keyin davom eting';

export function hasCustomerMapPin(
  lat: string | number | null | undefined,
  lng: string | number | null | undefined,
): boolean {
  if (lat == null || lng == null || lat === '' || lng === '') return false;
  const a = Number(lat);
  const b = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  if (a < -90 || a > 90 || b < -180 || b > 180) return false;
  if (a === 0 && b === 0) return false;
  return true;
}
