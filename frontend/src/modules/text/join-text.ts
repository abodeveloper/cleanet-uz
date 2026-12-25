/**
 * Bir qatordagi bir nechta fakt «A · B» bilan emas, oddiy yozuv bilan ajraladi
 * (egasi, 2026-12-22). Qo'riqchi: `no-dot-separators.spec.ts`.
 */
type Part = string | number | null | undefined | false;

const filled = (parts: readonly Part[]) =>
  parts.filter((p): p is string | number => p !== null && p !== undefined && p !== false && p !== '').map(String);

/** Gap ichidagi yorliq kichik harfda; qisqartma («SMS», «IP») o'zgarmaydi. */
export const lowerFirst = (text: string) =>
  /^\p{Lu}[\p{Lu}\d]/u.test(text) ? text : text.charAt(0).toLocaleLowerCase() + text.slice(1);

/**
 * Tarjima yorliqlari: «Jamoa rejasi, kunlik, har m² uchun». Ism yoki xodim yozgan
 * izoh bo'lsa ISHLATILMAYDI (kichik harfga tushib qoladi) — oddiy `join(', ')`.
 */
export const joinLabels = (parts: readonly Part[]) =>
  filled(parts)
    .map((p, i) => (i ? lowerFirst(p) : p))
    .join(', ');

/** O'zi to'liq gap yoki «Nomi: qiymat» bo'lgan qismlar: «Yopdi: Umid. Izoh: …». */
export const joinSentences = (parts: readonly Part[]) =>
  filled(parts)
    .map((p) => p.trim().replace(/\.$/, ''))
    .join('. ');

/** «Umid Qodirov (Yuvuvchi)»; ism noma'lum bo'lsa lavozimning o'zi. */
export const withRole = (name: string | null | undefined, role: string | null | undefined) =>
  name && role ? `${name} (${role})` : name || role || '';

/**
 * Izohni ko'rsatishda: 2026-12-23 gacha dastur avtomatik xarajat izohini « · »
 * bilan yozgan («Ish haqi varaqasi: 14–20 dekabr · avtomatik»). Bazadagi moliya
 * yozuvi o'zgartirilmaydi — faqat ko'rinishi.
 */
export const savedNote = (note: string) => note.replaceAll(' · ', ', ');

/** Jumla boshida turganda — birinchi harf katta. */
export const upperFirst = (text: string) =>
  text ? text.charAt(0).toLocaleUpperCase() + text.slice(1) : text;
