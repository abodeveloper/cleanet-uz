import type { CompensationPlan } from './types';

export type ItemPay = {
  /** Xizmat birligiga (m², kg, dona). */
  rate: number;
  /** `0` — hali o'lchanmagan: summa aytilmaydi, faqat tarif. */
  measure: number;
  /** Jamoada ishlansa — shu xodimning ulushi (0–1). */
  share: number;
  amount: number;
};

type Work =
  | { side: 'wash' | 'pack'; serviceId: string }
  /** Qo'shimcha ish («Dazmol»): haqi buyumda keladi, xodim tarifida emas. */
  | { side: 'work'; unitPay: number };

type Measured = {
  unitType?: string | null;
  area?: string | null;
  quantity?: number | null;
  share?: number;
};

/**
 * Shu buyum uchun xodimga qancha yoziladi — serverdagi hisob bilan bir xil
 * (`logMeasureAndEarn` × ulush). `null` — ko'rsatilmaydi: ishga haq
 * yoqilmagan yoki tarif qo'yilmagan («0 so'm» jarimadek o'qilardi).
 */
export function itemPayOf(plan: CompensationPlan, work: Work, item: Measured): ItemPay | null {
  if ((plan.resolved.workRatesEnabled ?? plan.workRatesEnabled) === false) return null;
  const rate = work.side === 'work' ? work.unitPay : sideRate(plan, work.side, work.serviceId);
  if (!(rate > 0)) return null;
  const measure = item.unitType === 'piece' ? Math.max(1, item.quantity ?? 1) : Number(item.area) || 0;
  const share = item.share ?? 1;
  return { rate, measure, share, amount: rate * measure * share };
}

/** Ikkala ishni qiladigan xodimda `rate` — yuvish, `packRate` — qadoqlash; aks holda `rate` lavozimining ishi. */
function sideRate(plan: CompensationPlan, side: 'wash' | 'pack', serviceId: string): number {
  const row = plan.serviceRates?.find((r) => r.serviceId === serviceId);
  if (!row) return 0;
  if (row.packRate != null) return side === 'pack' ? row.packRate : row.rate;
  return side === (plan.workerRole === 'packager' ? 'pack' : 'wash') ? row.rate : 0;
}
