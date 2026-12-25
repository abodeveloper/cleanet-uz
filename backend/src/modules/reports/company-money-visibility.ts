import { UserRole } from '../../common/enums';

/**
 * Korxona tushumi, foydasi va qarzi — rahbar va kassirniki. Menejer ko'rmaydi
 * (egasining qarori, 2026-12-25): ilgari «Umumiy ko'rinish» uni ko'rsatardi, AI
 * esa «menejerga yopiq» derdi. Menyuni yashirish himoya emas — summa serverdan
 * chiqmasin. Shakl o'zgarmaydi (eski mobil ilova maydonlarga tayanadi), qiymat
 * nol bo'ladi va `moneyHidden` belgisi qo'yiladi: ekran nolni ko'rsatmaydi.
 *
 * Bitta buyurtma summasi va narxlar bu yerda EMAS — menejerga ish uchun kerak.
 */
const MONEY_KEYS = new Set([
  'revenue',
  'profit',
  'expenses',
  'avgCheck',
  'debt',
  'unpaid',
  'completedRevenue',
  'paidRevenue',
  'totalRevenue',
  'todayRevenue',
  'totalWaived',
  'totalDebt',
  'totalOrderAmount',
  'orderAmount',
  'avgPrice',
]);
const NULL_KEYS = new Set([
  'revenueGrowth',
  'profitGrowth',
  'avgCheckGrowth',
  'margin',
  'collectionRate',
]);
/** Tartibining o'zi pulni bildiradigan ro'yxatlar. */
const LIST_KEYS = new Set(['topServices', 'topCustomers', 'topDebtors']);

export const companyMoneyHidden = (role: UserRole): boolean =>
  role === UserRole.MANAGER;

function strip<T>(value: T): T {
  if (Array.isArray(value)) return value.map(strip) as T;
  if (
    !value ||
    typeof value !== 'object' ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    return value;
  }
  const out: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(value)) {
    if (LIST_KEYS.has(key)) out[key] = [];
    else if (key === 'debtAging') {
      out[key] = Object.fromEntries(
        Object.keys((field ?? {}) as object).map((k) => [k, '0.00']),
      );
    } else if (MONEY_KEYS.has(key)) {
      out[key] = typeof field === 'number' ? 0 : '0.00';
    } else if (NULL_KEYS.has(key)) out[key] = null;
    else if (key === 'share') out[key] = typeof field === 'number' ? 0 : '0';
    else out[key] = strip(field);
  }
  return out as T;
}

export function withoutCompanyMoney<T extends object>(
  value: T,
): T & { moneyHidden: true } {
  return { ...strip(value), moneyHidden: true };
}
