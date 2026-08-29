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

export function monthToDateRange(now: Date = new Date()): PayrollPeriodRange {
  const year = now.getFullYear();
  const month = pad(now.getMonth() + 1);
  return {
    from: `${year}-${month}-01T00:00:00`,
    to: `${year}-${month}-${pad(now.getDate())}T23:59:59`,
  };
}
