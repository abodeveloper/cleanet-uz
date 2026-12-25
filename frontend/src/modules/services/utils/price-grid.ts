import { toNumberValue } from '@/lib/number-format';
import type { CatalogService } from '../types/service.types';

/** O'lcham yoki tur nomi. `id` — faqat oyna ichida: nomi o'zgarsa narxlari joyida qoladi. */
export type GridPart = { id: string; name: string };
export type GridAxis = 'sizes' | 'types';

/**
 * Kategoriya narxlari: o'lcham × tur. So'ralmaydigan savol (gilamda o'lcham)
 * `hidden` da — ro'yxatida bitta nomsiz qism turadi, narxlar o'shanga bog'langan.
 */
export type PriceGrid = {
  sizes: GridPart[];
  types: GridPart[];
  hidden: Record<GridAxis, boolean>;
  /** `express`, `onSite` — bo'sh bo'lsa asosiy narx. */
  cells: Record<string, { id?: string; price: string; express?: string; onSite?: string }>;
  next: number;
};

export const norm = (v: string | null | undefined) =>
  (v ?? '')
    .toLowerCase()
    .replace(/['‘’`ʻʼ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const SIZE = /^(\d+([.,]\d+)? ?kishilik|bolalar uchun|kichik|ortacha|katta)$/;

export const cellKey = (size: GridPart, type: GridPart) => `${size.id}:${type.id}`;

type Named = Pick<CatalogService, 'variantName' | 'sizeName' | 'typeName'>;

/**
 * Eski turda o'lcham va tur ajratilmagan — nomiga qarab joylanadi. Bu faqat
 * oynadagi boshlang'ich holat: rahbar ko'rib saqlagandagina yoziladi.
 */
export function variantParts(s: Named | null | undefined): { size: string; type: string } {
  if (s?.sizeName || s?.typeName) return { size: s.sizeName ?? '', type: s.typeName ?? '' };
  const name = s?.variantName ?? '';
  return SIZE.test(norm(name)) ? { size: name, type: '' } : { size: '', type: name };
}

export function buildGrid(rows: { id?: string; size: string; type: string; price: string; express?: string; onSite?: string }[]): PriceGrid {
  const grid: PriceGrid = { sizes: [], types: [], hidden: { sizes: false, types: false }, cells: {}, next: 0 };
  const part = (axis: GridAxis, name: string) => {
    const found = grid[axis].find((p) => norm(p.name) === norm(name));
    if (found) return found;
    const made = { id: `p${grid.next++}`, name };
    grid[axis].push(made);
    return made;
  };
  for (const r of rows) {
    grid.cells[cellKey(part('sizes', r.size), part('types', r.type))] = {
      id: r.id,
      price: r.price,
      express: r.express,
      onSite: r.onSite,
    };
  }
  for (const axis of ['sizes', 'types'] as const) {
    if (!grid[axis].length) part(axis, '');
    grid.hidden[axis] = grid[axis].length === 1 && !grid[axis][0].name;
  }
  return grid;
}

export function gridOfServices(services: CatalogService[]): PriceGrid {
  let rows = services.map((s) => ({ s, ...variantParts(s) }));
  // «1 kishilik» yonida «Par»: eski ro'yxat aralash. Ajratilsa yarmi bo'sh jadval chiqardi.
  const legacy = services.every((s) => !s.sizeName && !s.typeName);
  if (legacy && rows.some((r) => r.size) && rows.some((r) => !r.size)) {
    rows = services.map((s) => ({ s, size: '', type: s.variantName ?? '' }));
  }
  const seen = new Set<string>();
  return buildGrid(
    rows.map(({ s, size, type }) => {
      const key = `${norm(size)}|${norm(type)}`;
      // Turi yozilmagan ikki eski xizmat bitta katakka tushmasin.
      const own = seen.has(key) ? s.name : type;
      seen.add(`${norm(size)}|${norm(own)}`);
      return {
        id: s.id,
        size,
        type: own,
        price: String(s.pricePerUnit),
        express: s.expressPricePerUnit == null ? '' : String(s.expressPricePerUnit),
        onSite: s.onSitePricePerUnit == null ? '' : String(s.onSitePricePerUnit),
      };
    }),
  );
}

/** Yashirin savol ochiladi (narxlar birinchi nomga o'tadi), ochig'iga yana bittasi qo'shiladi. */
export function addPart(grid: PriceGrid, axis: GridAxis): PriceGrid {
  if (grid.hidden[axis]) return { ...grid, hidden: { ...grid.hidden, [axis]: false } };
  return { ...grid, [axis]: [...grid[axis], { id: `p${grid.next}`, name: '' }], next: grid.next + 1 };
}

/** Oxirgisi olinsa savolning o'zi yo'qoladi, narxlar qoladi; aks holda shu qism narxlari ham ketadi. */
export function removePart(grid: PriceGrid, axis: GridAxis, id: string): PriceGrid {
  if (grid[axis].length === 1) {
    return { ...grid, [axis]: [{ ...grid[axis][0], name: '' }], hidden: { ...grid.hidden, [axis]: true } };
  }
  const at = axis === 'sizes' ? 0 : 1;
  return {
    ...grid,
    [axis]: grid[axis].filter((p) => p.id !== id),
    cells: Object.fromEntries(Object.entries(grid.cells).filter(([k]) => k.split(':')[at] !== id)),
  };
}

export const renamePart = (grid: PriceGrid, axis: GridAxis, id: string, name: string): PriceGrid => ({
  ...grid,
  [axis]: grid[axis].map((p) => (p.id === id ? { ...p, name } : p)),
});

export const setCell = (
  grid: PriceGrid,
  key: string,
  value: string,
  field: 'price' | 'express' | 'onSite' = 'price',
): PriceGrid => ({
  ...grid,
  cells: { ...grid.cells, [key]: { ...(grid.cells[key] ?? { price: '' }), [field]: value } },
});

/** Bir nechta katakka birdan (tezkor narxni foiz bilan to'ldirish). */
export const setCells = (grid: PriceGrid, field: 'express' | 'onSite', values: Record<string, string>): PriceGrid =>
  Object.entries(values).reduce((g, [key, value]) => setCell(g, key, value, field), grid);

export function partProblem(grid: PriceGrid, axis: GridAxis, part: GridPart): 'required' | 'duplicate' | null {
  if (grid.hidden[axis]) return null;
  if (!norm(part.name)) return 'required';
  return grid[axis].some((p) => p.id !== part.id && norm(p.name) === norm(part.name)) ? 'duplicate' : null;
}

/** Narxi bor kataklar — bo'sh katak «bunday xizmat yo'q» degani. */
export function pricedCells(grid: PriceGrid) {
  return grid.sizes.flatMap((size) =>
    grid.types.flatMap((type) => {
      const key = cellKey(size, type);
      const cell = grid.cells[key];
      const price = toNumberValue(cell?.price ?? '') ?? 0;
      if (price <= 0) return [];
      return [{ key, id: cell?.id, sizeName: size.name.trim() || null, typeName: type.name.trim() || null, pricePerUnit: price }];
    }),
  );
}

export function gridProblem(grid: PriceGrid): 'name' | 'price' | null {
  const bad = (['sizes', 'types'] as const).some((axis) => grid[axis].some((p) => partProblem(grid, axis, p)));
  if (bad) return 'name';
  return pricedCells(grid).length ? null : 'price';
}

/** Oynada turgan, lekin narxi yoki nomi olib tashlangan xizmatlar. */
export function removedIds(grid: PriceGrid, before: { id: string }[]): string[] {
  const kept = new Set(pricedCells(grid).map((c) => c.id));
  return before.map((s) => s.id).filter((id) => !kept.has(id));
}
