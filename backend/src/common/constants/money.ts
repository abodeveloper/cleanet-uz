/**
 * Bitta yozuvdagi eng katta summa. Pul ustunlarining eng tori
 * `numeric(12,2)` (to'lov, chiqim) — undan katta son bazaga sig'maydi va
 * ilgari foydalanuvchiga bazaning xom «numeric field overflow» xatosi
 * chiqardi. Chegara DTO'da tekshiriladi, ya'ni xato tushunarli matn bilan
 * va hech narsa yozilmasdan qaytadi.
 */
export const MAX_MONEY_AMOUNT = 9_999_999_999.99;

export const MAX_MONEY_MESSAGE =
  'Summa juda katta — bitta yozuvda 9 999 999 999 so‘mdan oshmasligi kerak';
