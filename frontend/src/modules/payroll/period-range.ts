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
