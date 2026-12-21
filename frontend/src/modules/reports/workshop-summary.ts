import type { WorkforceRoleSummaries, WorkforceRow } from './api/analytics.api';

/**
 * «Lavozim bo'yicha»dagi «Tsex xodimi» tabining kartalari — yuvuvchi va
 * qadoqlovchi qatorlari bitta (egasi 2026-12-21: odam — tsex xodimi, ish —
 * yuvish/qadoqlash). Har xodim qatori serverda allaqachon uning HAMMA ishini
 * sanaydi (`getWorkforce`: barcha ish turlari yig'indisi), shuning uchun
 * birlashtirish faqat qo'shish. Server `roleSummaries.washer/packager` ni
 * qaytarishda davom etadi — muzlatilgan mobil ilova o'qishi mumkin; yangi
 * kalit qo'shilmadi, chunki shu qatorlardan aniq bir xil hisob chiqadi.
 * Hisob server `buildRoleSummaries` bilan bir xil: qayta yuvish ulushi —
 * qaytganlar ÷ (sanalgan + qaytgan), o'rtachalar o'rtachasi emas.
 */
export type WorkshopSummary = WorkforceRoleSummaries['packager'] & {
  workerCount: number;
};

export function workshopSummary(rows: readonly WorkforceRow[]): WorkshopSummary {
  const sum = (pick: (r: WorkforceRow) => number) => rows.reduce((s, r) => s + pick(r), 0);
  const counted = sum((r) => r.itemsCounted);
  const returned = sum((r) => r.itemsReturned);
  return {
    workerCount: rows.length,
    totalPay: sum((r) => Number(r.earned)).toFixed(2),
    workShare: sum((r) => Number(r.workCount)).toFixed(2),
    itemsParticipated: counted,
    measureSqm: sum((r) => Number(r.measureSqm)).toFixed(2),
    measureKg: sum((r) => Number(r.measureKg)).toFixed(2),
    avgRewashRate: counted + returned > 0 ? ((returned / (counted + returned)) * 100).toFixed(1) : '0.0',
    ordersStored: sum((r) => r.ordersStored),
  };
}
