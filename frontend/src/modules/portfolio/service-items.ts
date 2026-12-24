import type { PortfolioServiceOption } from './portfolio.api';

export type ServiceItem = { name: string; kind: string | null; ids: string[] };

/**
 * E'lon va maqola BUYUM haqida («Gilam», «Parda»), turi haqida emas: 40 ta
 * «Adyol yuvish (Bolalar uchun, qalin)» o'rniga har buyum bir marta (egasi,
 * 2026-12-24). Turini mijoz buyurtma formasida tanlaydi. Bazada shu buyumning
 * birinchi xizmati saqlanadi — alohida «buyum» jadvali yo'q.
 */
export function serviceItems(services: PortfolioServiceOption[]): ServiceItem[] {
  const items = new Map<string, ServiceItem>();
  for (const s of services) {
    const key = s.item.toLowerCase();
    const found = items.get(key);
    if (found) found.ids.push(s.id);
    else items.set(key, { name: s.item, kind: s.kind, ids: [s.id] });
  }
  return [...items.values()];
}

/** Saqlangan xizmat qaysi buyumniki (ilgari aniq turi tanlangan bo'lsa ham). */
export function itemOf(items: ServiceItem[], serviceId: string | null): ServiceItem | undefined {
  return serviceId ? items.find((i) => i.ids.includes(serviceId)) : undefined;
}
