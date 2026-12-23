import type { CustomerAppCatalogService } from '@/modules/customer-app';

/** Bitta BUYUM va uning turlari («Ko‘rpa»: 1 kishilik, 2 kishilik …). */
export type ServiceGroup = {
  key: string;
  name: string;
  kind?: string | null;
  services: CustomerAppCatalogService[];
};

/**
 * Bir buyumning turlari — bitta karta, ro'yxat tartibi saqlanadi. Yolg'iz
 * xizmatda to'liq nom (turi bilan): tanlov yo'q, turi esa ko'rinib tursin.
 * Eski serverda `groupKey` yo'q — har xizmat o'z kartasida.
 */
export function groupServices(list: CustomerAppCatalogService[]): ServiceGroup[] {
  const groups = new Map<string, ServiceGroup>();
  for (const s of list) {
    const key = s.groupKey || s.id;
    const g = groups.get(key);
    if (g) {
      g.services.push(s);
      g.name = g.services[0].itemName ?? g.name;
    } else groups.set(key, { key, name: s.name, kind: s.kind, services: [s] });
  }
  return [...groups.values()];
}

/** Turi kiritilmagan bo'lsa — xizmat nomi («Gilam yuvish»): ikki «Gilam» farqlansin. */
export function variantLabel(s: CustomerAppCatalogService): string {
  return s.variant ?? s.serviceName ?? s.name;
}

/**
 * O'lchamlar — faqat HAMMA turida o'lcham ham, tur ham bo'lsa va ikkalasi ham
 * haqiqiy savol bo'lsa. Aks holda bitta ro'yxat: yarmi savolga tushmay qolardi.
 */
export function groupSizes(g: ServiceGroup): string[] {
  if (!g.services.every((s) => s.sizeName && s.typeName)) return [];
  const sizes = [...new Set(g.services.map((s) => s.sizeName!))];
  return sizes.length > 1 && new Set(g.services.map((s) => s.typeName)).size > 1 ? sizes : [];
}

/** Turning o'zida vergul bo'lsa («1 kishilik, qalin») — orasida nuqtali vergul, aks holda chalkashadi. */
export function joinVariants(labels: string[]): string {
  return labels.join(labels.some((l) => l.includes(',')) ? '; ' : ', ');
}

/** Kartadagi qisqa ro'yxat: o'lchamli buyumda faqat o'lchamlari. */
export function groupSummary(g: ServiceGroup): string {
  const sizes = groupSizes(g);
  return joinVariants(sizes.length ? sizes : g.services.map(variantLabel));
}

/**
 * Guruhning eng past narxi. `from` — boshqa turlari qimmatroq («70 000 dan»).
 * Birligi har xil (dona va m²) bo'lsa solishtirib bo'lmaydi — `null`.
 */
export function groupPrice(g: ServiceGroup): { price: string; from: boolean } | null {
  const priced = g.services.filter((s) => s.price && s.rate);
  if (!priced.length || new Set(priced.map((s) => s.unit)).size > 1) return null;
  const low = priced.reduce((a, b) => (b.rate! < a.rate! ? b : a));
  return { price: low.price!, from: priced.some((s) => s.rate !== low.rate) };
}

/** Hisoblagich qisqa: avval har buyumdan bittadan, joy qolsa — boshqa turlari. */
export function spreadServices(list: CustomerAppCatalogService[], limit: number): CustomerAppCatalogService[] {
  const groups = groupServices(list);
  const picked = new Set(
    [...groups.map((g) => g.services[0]), ...groups.flatMap((g) => g.services.slice(1))].slice(0, limit),
  );
  return groups.flatMap((g) => g.services).filter((s) => picked.has(s));
}
