import { ServiceUnitType } from '../../common/enums';

/**
 * Sex doskasidagi «eng band» qoidasi.
 *
 * Avval faqat buyum soni sanalardi: 2 ta kichik gilam = 2 ta katta gilam.
 * Endi avvalo o‘lcham (m² / kg / dona × jamoa ulushi), keyin buyum soni,
 * keyin asosiy (yulduzcha), oxirida ism.
 */

export type WorkshopLoadItem = {
  isLead?: boolean;
  share?: string | null;
  area?: string | null;
  quantity?: number | null;
  unitType?: string | null;
};

export type WorkshopLoadWorker = {
  workerName: string;
  items: WorkshopLoadItem[];
};

/** 0..1 ulush (backend 0..1 yoki 0..100 qaytarishi mumkin). */
export function shareWeight(share?: string | null): number {
  if (share == null || share === '') return 0;
  const n = Number(share);
  if (!Number.isFinite(n)) return 0;
  return n <= 1 ? n : n / 100;
}

/** Buyumning o‘lchov birligi: m², kg yoki dona. O‘lcham yo‘q — 1. */
export function itemMeasure(item: WorkshopLoadItem): number {
  const unit = item.unitType;
  if (unit === ServiceUnitType.PIECE) {
    const q = item.quantity ?? 1;
    return q > 0 ? q : 1;
  }
  const area = Number(item.area);
  if (Number.isFinite(area) && area > 0) return area;
  const q = item.quantity ?? 0;
  if (q > 0) return q;
  return 1;
}

/** Shu xodimning shu buyumdagi ish hajmi (o‘lcham × ulush). */
export function itemVolume(item: WorkshopLoadItem): number {
  const share = shareWeight(item.share);
  return itemMeasure(item) * (share > 0 ? share : 1);
}

export function workshopLoad(worker: WorkshopLoadWorker) {
  const items = worker.items.length;
  const leads = worker.items.filter((item) => item.isLead).length;
  const volume = worker.items.reduce(
    (sum, item) => sum + itemVolume(item),
    0,
  );
  return { items, leads, volume };
}

/** Bandroq xodim oldin (manfiy = a birinchi). */
export function compareWorkshopLoad(
  a: WorkshopLoadWorker,
  b: WorkshopLoadWorker,
): number {
  const left = workshopLoad(a);
  const right = workshopLoad(b);
  if (Math.abs(left.volume - right.volume) > 0.001) {
    return right.volume - left.volume;
  }
  if (left.items !== right.items) return right.items - left.items;
  if (left.leads !== right.leads) return right.leads - left.leads;
  return a.workerName.localeCompare(b.workerName, 'uz');
}

export function pickBusiest(workers: WorkshopLoadWorker[]): {
  name: string | null;
  count: number;
} {
  const working = workers.filter((w) => w.items.length > 0);
  if (working.length === 0) return { name: null, count: 0 };
  const best = [...working].sort(compareWorkshopLoad)[0];
  return { name: best.workerName, count: best.items.length };
}
