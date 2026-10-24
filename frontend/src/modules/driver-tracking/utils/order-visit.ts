import { vehicleDurationText } from "./vehicle-status";

type T = (key: string, params?: Record<string, string | number>) => string;

/** Taxtadagi belgi — server `boardVisit` (order-visit-rules.ts). */
export interface BoardVisit {
  /** Tasdiqlangan tashrif, haydovchi hali mijoz oldida. */
  atCustomerSince: string | null;
  /** Amal paytida mijozdan shuncha uzoqda va tashrif topilmagan. */
  mismatchM: number | null;
}

/** «850 m», «2,3 km». */
export function visitDistanceText(m: number): string {
  return m < 1000
    ? `${Math.round(m)} m`
    : `${(m / 1000).toFixed(1).replace(".", ",")} km`;
}

/**
 * Dispetcher taxtasidagi BITTA belgi (web va mobil): «Mijoz oldida · 5 daqiqa»
 * yoki «Joy mos emas · 2,3 km». Ikkalasi birga bo'lmaydi — mos kelmaslik
 * faqat tashrif TOPILMAGANDA yoziladi.
 */
export function boardVisitLabel(
  t: T,
  visit: BoardVisit | null | undefined,
  now: number,
): { tone: "ok" | "warn"; text: string } | null {
  if (!visit) return null;
  if (visit.atCustomerSince) {
    const min = Math.max(
      0,
      Math.floor((now - Date.parse(visit.atCustomerSince)) / 60_000),
    );
    return {
      tone: "ok",
      text: t("orderVisit.boardAtCustomer", {
        duration: vehicleDurationText(t, min),
      }),
    };
  }
  if (visit.mismatchM != null) {
    return {
      tone: "warn",
      text: t("orderVisit.boardMismatch", {
        distance: visitDistanceText(visit.mismatchM),
      }),
    };
  }
  return null;
}
