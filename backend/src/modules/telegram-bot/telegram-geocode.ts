/**
 * Botda matn manzil → geokod takliflari — sof qoidalar.
 * Avtomatik pin YO‘Q: mijoz tanlamaguncha koordinata yozilmaydi.
 */

export const TELEGRAM_GEOCODE_PICK_LIMIT = 3;

/** Telegram inline tugma matni — 64 belgi chegarasi. */
export const TELEGRAM_GEOCODE_BUTTON_MAX = 60;

export type TelegramGeocodeOption = {
  lat: number;
  lng: number;
  /** So‘rov/mijoz manzili uchun to‘liqroq matn. */
  label: string;
  /** Inline tugmada ko‘rinadigan qisqa matn. */
  buttonLabel: string;
};

export function truncateTelegramButton(
  raw: string,
  max: number = TELEGRAM_GEOCODE_BUTTON_MAX,
): string {
  const t = raw.trim().replace(/\s+/g, ' ');
  if (t.length <= max) return t;
  return `${t.slice(0, Math.max(1, max - 1))}…`;
}

/** Qidiruv natijasidan tanlov ro‘yxati (bo‘sh = faqat matn). */
export function telegramGeocodeOptions(
  hits: Array<{ lat: number; lng: number; displayName: string }>,
  limit: number = TELEGRAM_GEOCODE_PICK_LIMIT,
): TelegramGeocodeOption[] {
  const out: TelegramGeocodeOption[] = [];
  for (const h of hits) {
    if (out.length >= limit) break;
    if (!Number.isFinite(h.lat) || !Number.isFinite(h.lng)) continue;
    const label = h.displayName.trim().replace(/\s+/g, ' ').slice(0, 300);
    if (!label) continue;
    out.push({
      lat: h.lat,
      lng: h.lng,
      label,
      buttonLabel: truncateTelegramButton(label),
    });
  }
  return out;
}
