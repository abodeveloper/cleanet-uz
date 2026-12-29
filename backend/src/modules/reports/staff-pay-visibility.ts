/**
 * «Xodimlar maoshini ko'rish» o'chiq menejerga hisobot javobidan maosh
 * olib tashlanadi — menyuni yashirish himoya emas, summa serverdan chiqmasin.
 * Sof funksiya: shakl o'zgarmaydi (frontend maydonlarga tayanadi), faqat qiymat.
 */
const MONEY_KEYS = new Set([
  'earned',
  'baseAmount',
  'variableAmount',
  'bonusAmount',
  'penaltyAmount',
  'totalPay',
  'totalEarned',
  'monthlySalary',
]);
// `payBreakdown` butunlay: ichida kunlik stavka va oklad ham bor.
const NULL_KEYS = new Set([
  'percent',
  'perOrder',
  'earnedGrowth',
  'payBreakdown',
]);

export function stripStaffPay<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripStaffPay) as T;
  if (
    !value ||
    typeof value !== 'object' ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    return value;
  }
  const out: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(value)) {
    if (MONEY_KEYS.has(key)) out[key] = typeof field === 'number' ? 0 : '0.00';
    else if (NULL_KEYS.has(key)) out[key] = null;
    else out[key] = stripStaffPay(field);
  }
  return out as T;
}
