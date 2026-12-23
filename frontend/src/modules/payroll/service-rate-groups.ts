import type { CompensationServiceRate, RateLine } from './types';

/** Bir xil tarifli turlar bitta qatorda. */
export type ServiceRateRowView = CompensationServiceRate & { key: string; variants: string[] };

export type ServiceRateKind = {
  key: string;
  title: string;
  itemKind?: string;
  unitType: CompensationServiceRate['unitType'];
  /** Bir nechta turi bor va hammasi bitta tarifda. */
  allSame: boolean;
  rows: ServiceRateRowView[];
};

export type ServiceRateGroup = {
  id: string;
  /** `null` — bo'limsiz xizmatlar yoki korxonada bo'lim yo'q. */
  name: string | null;
  own: boolean;
  /** Nechta xizmat (birlashtirilmagan). */
  count: number;
  kinds: ServiceRateKind[];
};

const rateKey = (r: CompensationServiceRate) =>
  [r.rate, r.companyRate, r.packRate, r.companyPackRate].join('|');

/**
 * Tarif ro'yxati bo'limlar bo'yicha, xodimniki birinchi; har buyum
 * bitta sarlavha ostida, bir xil tarifli turlari bitta qatorda. Ilgari 39 xizmat alifbo tartibida turardi va
 * faqat gilam yuvadigan odam o'zinikini «Adyol»lar orasidan qidirardi. Hech bir
 * tarif yashirilmaydi: yordamga o'tgan odam boshqa bo'lim tarifida oladi.
 */
export function groupServiceRates(rates: CompensationServiceRate[], lines: RateLine[] = []): ServiceRateGroup[] {
  const known = new Set(lines.map((l) => l.id));
  const lineOf = (r: CompensationServiceRate) => (r.washLineId && known.has(r.washLineId) ? r.washLineId : 'none');
  const groups = [...lines, { id: 'none', name: null, own: !lines.length || !lines.some((l) => l.own) }];
  return groups
    .map(({ id, name, own }) => {
      const rows = rates.filter((r) => lineOf(r) === id);
      return { id, name, own, count: rows.length, kinds: mergeKinds(rows) };
    })
    .filter((g) => g.count > 0)
    .sort((a, b) => Number(b.own) - Number(a.own));
}

function mergeKinds(rates: CompensationServiceRate[]): ServiceRateKind[] {
  const kinds = new Map<string, CompensationServiceRate[]>();
  for (const r of rates) {
    // Bir buyum ham donaga, ham m² ga bo'lsa — alohida: birlik sarlavhada turadi.
    const kind = `${r.kindKey ?? r.serviceId}|${r.unitType}`;
    kinds.set(kind, [...(kinds.get(kind) ?? []), r]);
  }
  return [...kinds].map(([key, list]) => {
    const same = new Map<string, CompensationServiceRate[]>();
    for (const r of list) same.set(rateKey(r), [...(same.get(rateKey(r)) ?? []), r]);
    const first = list[0]!;
    return {
      key,
      title: first.kindName ?? first.serviceName,
      itemKind: first.itemKind,
      unitType: first.unitType,
      allSame: same.size === 1 && list.length > 1,
      rows: [...same].map(([rate, rows]) => ({ ...rows[0]!, key: rate, variants: rows.flatMap((r) => r.variantName ?? []) })),
    };
  });
}
