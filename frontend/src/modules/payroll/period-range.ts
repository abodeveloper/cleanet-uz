import { formatDayKeyRange } from './account-statement';

/**
 * Shaxsiy oylik ko'rsatkichlar davri — «shu oy boshidan bugungacha».
 *
 * Web va mobil bosh sahifada bir xil oraliq kerak, shuning uchun UI'da emas,
 * ulashilgan qatlamda turadi (mobil `@/modules/*` ni aynan shu fayllardan oladi).
 */
export interface PayrollPeriodRange {
  from: string;
  to: string;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Chegara KALENDAR KUNI bo'lib yuboriladi (`2026-09-19`), mintaqasiz
 * `…T23:59:59` satri emas: kun boshi/oxirini biznes mintaqasida (Toshkent)
 * server hisoblaydi (`businessDayEdge`). Ilgari bu satr backendda UTC deb
 * o'qilar va davr 5 soatga surilardi.
 */
export function monthToDateRange(now: Date = new Date()): PayrollPeriodRange {
  const year = now.getFullYear();
  const month = pad(now.getMonth() + 1);
  return {
    from: `${year}-${month}-01`,
    to: `${year}-${month}-${pad(now.getDate())}`,
  };
}

/** Oy boshidan oy oxirigacha (kalendar UI). */
export function fullMonthDateRange(
  year: number,
  monthIndex: number,
): PayrollPeriodRange {
  const month = pad(monthIndex + 1);
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return {
    from: `${year}-${month}-01`,
    to: `${year}-${month}-${pad(lastDay)}`,
  };
}

/**
 * Joriy TO'LOV DAVRI (server: `GET /payroll/me/pay-period`). Korxona haftada
 * to'lasa — to'lov haftasi, aks holda oy. «Mening statistikam» shu davrni
 * ko'rsatadi: ilgari hamma joyda kalendar oy edi va haftada haq oladigan
 * xodim ekrandagi raqamni qo'liga tegadigan pul bilan solishtira olmasdi.
 */
export interface PayPeriod {
  kind: 'week' | 'month';
  /** Davr boshi va oxiri — kalendar kuni (`YYYY-MM-DD`). */
  from: string;
  to: string;
  /** Bugungi biznes kuni (Toshkent) — serverdan, brauzer soatidan emas. */
  today: string;
}

/** Statistika oralig'i: davr boshidan BUGUNGACHA (davr oxiridan oshmaydi). */
export function payPeriodToDate(period: PayPeriod): PayrollPeriodRange {
  return { from: period.from, to: period.today < period.to ? period.today : period.to };
}

/**
 * Davrning IXCHAM nomi — sarlavha yonidagi belgi uchun: hafta — «5–11
 * oktabr» (yil faqat ikki chekka turli yilda bo'lsa), oy — «Oktabr».
 * Ilgari sarlavhada «to'lov haftasi: 5 oktabr 2026 — 11 oktabr 2026» deb
 * yozilardi: yil ikki marta, oy ikki marta — sarlavhadan uzun izoh.
 * `months` — lokal oy nomlari (`date.months`), ingliz tilida oy oldin.
 */
export function payPeriodLabel(
  period: PayPeriod,
  months: readonly string[],
  monthFirst = false,
): string {
  if (period.kind === 'week') {
    return formatDayKeyRange(period.from, period.to, months, monthFirst);
  }
  const name = months[Number(period.from.slice(5, 7)) - 1] ?? '';
  return `${name.charAt(0).toLocaleUpperCase()}${name.slice(1)}`;
}
