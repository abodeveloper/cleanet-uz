import { UserRole } from '../../common/enums';

/**
 * Korxona tushumi, foydasi va qarzi — rahbar va kassirniki. Menejer ko'rmaydi,
 * operator ham (2026-12-30): bosh sahifa javobida jami tushum va qarz borardi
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
  // Xodim natijasi: jamoa bo'yicha qo'shilsa korxona tushumi chiqadi.
  'revenueGenerated',
  'revenueDelivered',
  'paymentsAmount',
  'cashCollected',
  'confirmedAmount',
]);
const NULL_KEYS = new Set([
  'revenueGrowth',
  'profitGrowth',
  'avgCheckGrowth',
  'margin',
  'collectionRate',
  'cashCollectedGrowth',
]);
/** Tartibining o'zi pulni bildiradigan ro'yxatlar. */
const LIST_KEYS = new Set(['topServices', 'topCustomers', 'topDebtors']);

export const companyMoneyHidden = (role: UserRole): boolean =>
  role === UserRole.MANAGER || role === UserRole.OPERATOR;

/**
 * `amount`, `value` umumiy nomlar (maoshda ham bor), shuning uchun faqat o'z
 * joyida yashiriladi: bekor bo'lgan buyurtmalar summasi va kassir qabul qilgani.
 */
function localMoneyKeys(parentKey: string, value: object): readonly string[] {
  if (parentKey === 'cancelled') return ['value'];
  if (parentKey === 'byMethod') return Object.keys(value);
  const kind = (value as { kind?: unknown }).kind;
  return parentKey === 'cashier' || kind === 'cashier' ? ['amount'] : [];
}

/** Shakl saqlanadi: `{ current, previous }` satrga aylansa ekran yiqilardi. */
function zeroed(field: unknown): unknown {
  if (typeof field === 'number') return 0;
  if (field && typeof field === 'object' && !Array.isArray(field)) {
    return Object.fromEntries(Object.keys(field).map((k) => [k, 0]));
  }
  return '0.00';
}

function strip<T>(value: T, parentKey = ''): T {
  if (Array.isArray(value)) {
    return value.map((v: unknown) => strip(v, parentKey)) as T;
  }
  if (
    !value ||
    typeof value !== 'object' ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    return value;
  }
  const local = localMoneyKeys(parentKey, value);
  const out: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(value)) {
    if (LIST_KEYS.has(key)) out[key] = [];
    else if (key === 'debtAging') {
      out[key] = Object.fromEntries(
        Object.keys((field ?? {}) as object).map((k) => [k, '0.00']),
      );
    } else if (MONEY_KEYS.has(key) || local.includes(key)) {
      out[key] = zeroed(field);
    } else if (NULL_KEYS.has(key)) out[key] = null;
    else if (key === 'share') out[key] = typeof field === 'number' ? 0 : '0';
    else out[key] = strip(field, key);
  }
  return out as T;
}

export function withoutCompanyMoney<T extends object>(
  value: T,
): T & { moneyHidden: true } {
  return { ...strip(value), moneyHidden: true };
}
