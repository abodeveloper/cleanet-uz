/**
 * Buyurtma to‘lovida qo‘lda «kechish turi» kerakmi?
 *
 * Limit ichida (`≤ autoLimit`) tizim o‘zi `threshold` qo‘yadi —
 * tur so‘ralmaydi, tasdiq ham yo‘q. Limitdan ortiqda sabab/tur kerak
 * (maydon xodimida tasdiq navbati).
 *
 * Qarz yopishda bu qoida ISHLAMAYDI — u yerda tur har doim majburiy
 * (`threshold` taqiqlangan).
 */
export function orderWaiveNeedsManualType(
  waiveAmount: number,
  autoLimit: number,
): boolean {
  return waiveAmount > autoLimit + 0.01;
}
