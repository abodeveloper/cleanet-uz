import type { CustomerAppCatalogService } from '@/modules/customer-app';

export type OrderType = 'standard' | 'express';

/**
 * «Standart / Tezkor» savoli faqat sexda va tanlanganlardan birida tezkor
 * narx bo'lsa (server ham shu shartda oladi): narxi kiritilmagan korxonada
 * tezkor standart narxda va'da qilingan bo'lardi.
 */
export function offersExpress(mode: 'workshop' | 'on_site' | null, chosen: CustomerAppCatalogService[]): boolean {
  return mode === 'workshop' && chosen.some((s) => s.expressRate != null);
}

/** Tezkor narxi yo'q xizmat tezkor buyurtmada ham standart narxda (`catalogUnitPrice`). */
export function rateOf(s: CustomerAppCatalogService, type: OrderType, addonIds: string[] = []): number | null {
  const base = (type === 'express' ? s.expressRate : null) ?? s.rate ?? null;
  if (base == null) return null;
  // Qo'shimcha xizmat birlik narxiga qo'shiladi — buyurtmada ham shunday hisoblanadi.
  return (s.addons ?? []).filter((a) => addonIds.includes(a.id)).reduce((sum, a) => sum + a.rate, base);
}

export function priceOf(s: CustomerAppCatalogService, type: OrderType): string | null {
  return (type === 'express' ? s.expressPrice : null) ?? s.price;
}
