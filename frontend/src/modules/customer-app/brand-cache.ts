/**
 * Korxona rangini qurilmada eslab qolish — Kabinet keyingi safar server
 * javobini kutmay o'z rangida ochilsin (avval standart ko'k chiqib, keyin
 * almashardi). Faqat ko'rinish: o'qib bo'lmasa (maxfiy oyna, tozalangan
 * sayt ma'lumoti) — `undefined`, ya'ni «noma'lum», xato emas.
 */
const key = (companyId: string) => `cleanet-kabinet-color-${companyId}`;

/** `undefined` — hali bilinmaydi; `null` — korxona rang tanlamagan (standart). */
export function readBrandColor(companyId: string): string | null | undefined {
  try {
    const v = window.localStorage.getItem(key(companyId));
    return v === null ? undefined : v || null;
  } catch {
    return undefined;
  }
}

export function saveBrandColor(companyId: string, color: string | null | undefined): void {
  if (color === undefined) return;
  try {
    window.localStorage.setItem(key(companyId), color ?? '');
  } catch {
    /* saqlab bo'lmasa — keyingi safar server javobini kutadi */
  }
}
