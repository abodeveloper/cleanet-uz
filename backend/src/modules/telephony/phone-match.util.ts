/**
 * Raqamlarni solishtirish uchun normallashtirish.
 *
 * Provayder `998901234567`, mijoz kartochkasida esa `+998 90 123-45-67` yoki
 * `901234567` bo'lishi mumkin. Bazadagi format erkin (varchar), shuning uchun
 * faqat raqamlarni qoldirib, oxirgi 9 ta belgini (milliy raqam) solishtiramiz.
 */
export const PHONE_MATCH_LENGTH = 9;

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

/** Solishtirish kaliti. Raqam juda qisqa bo'lsa `null`. */
export function phoneMatchKey(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const digits = digitsOnly(value);
  if (digits.length < PHONE_MATCH_LENGTH) {
    return null;
  }
  return digits.slice(-PHONE_MATCH_LENGTH);
}
