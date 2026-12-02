/**
 * «Oila a'zosi» qoidalari — sof funksiyalar (servis va testlar ulashadi).
 */

/**
 * «Yaqinlarni kuzatish» o'chirilgan (egasi 2026-12-02): asosiy holat — buyurtma
 * boshqa raqamdan — «Boshqa raqam bilan kirish» bilan yopilgan, kuzatish esa
 * kam ishlatiladi va Kabinetda «kimning kartasi ochiq» chalkashligini berdi.
 * Jadval va kod turadi: qaytarish — shu bayroqni `true` qilish (+ frontend
 * `CUSTOMER_FAMILY_ENABLED`). O'chiq paytda: qo'shib bo'lmaydi, boshqa kartaga
 * o'tib bo'lmaydi, botga nusxa ketmaydi. Specs uni o'zi yoqadi (obyekt — o'zgaruvchan).
 */
export const FAMILY_SWITCH = { enabled: false };

/** Bitta kartani ko'pi bilan shuncha odam kuzatadi. */
export const FAMILY_MAX_MEMBERS = 5;

export type FamilyAddError =
  'phone' | 'own_phone' | 'duplicate' | 'limit' | 'not_found';

/** Raqam oxirgi 9 raqami bo'yicha solishtiriladi (+998 va bo'shliqlarsiz). */
export function phoneLocal(raw: string | null | undefined): string | null {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (digits.length < 9) return null;
  return digits.slice(-9);
}

/**
 * Qo'shish mumkinmi. `active` — kartaning hozirgi faol kuzatuvchilari
 * (raqamlari). Egasining o'z raqami — kuzatuvchi emas.
 */
export function familyAddBlock(input: {
  memberPhone: string | null;
  ownerPhone: string | null;
  active: readonly string[];
}): FamilyAddError | null {
  const member = phoneLocal(input.memberPhone);
  if (!member) return 'phone';
  if (member === phoneLocal(input.ownerPhone)) return 'own_phone';
  if (input.active.some((p) => phoneLocal(p) === member)) return 'duplicate';
  if (input.active.length >= FAMILY_MAX_MEMBERS) return 'limit';
  return null;
}

/** Kuzatuvchiga boradigan nusxaning birinchi qatori — kimning kartasi. */
export function familyHeading(ownerName: string, locale: 'uz' | 'ru'): string {
  const name = ownerName.trim();
  return locale === 'ru' ? `👪 Ваш близкий: ${name}` : `👪 Yaqiningiz: ${name}`;
}
