/**
 * Haydovchining ikki qadamli xizmat tanlovi: avval BUYUM (plitka, rasm bilan),
 * keyin uning o'lchami va turi. 40+ xizmatli ro'yxat o'rniga ~12 plitka va
 * 2–5 tugma (egasi 2026-12-10, mockup `docs/mockups/2026-12-10-xizmat-tanlash.jpg`).
 * O'lcham × tur ajratish — narx jadvalidagi `variantParts` bilan bir xil.
 */
import type { OrderFormService } from '@/modules/orders/types/order.types';
import { norm, variantParts } from '@/modules/services/utils/price-grid';

export type ServiceTile = {
  key: string;
  name: string;
  kind: string | null;
  services: OrderFormService[];
  /** Bo'sh — bu savol so'ralmaydi (gilamda o'lcham yo'q). */
  sizes: string[];
  types: string[];
};

export type TilePick = { size: string; type: string };

const itemNameOf = (s: OrderFormService) => s.itemName?.trim() || s.name;

/** Plitkalar — server tartibida (ko'p ishlatilgani birinchi), tugmalar ham. */
export function groupServiceTiles(services: OrderFormService[]): ServiceTile[] {
  const tiles = new Map<string, ServiceTile>();
  for (const s of services) {
    const name = itemNameOf(s);
    const key = norm(name);
    let tile = tiles.get(key);
    if (!tile) {
      tile = { key, name, kind: s.itemKind ?? null, services: [], sizes: [], types: [] };
      tiles.set(key, tile);
    }
    tile.services.push(s);
    const { size, type } = variantParts(s);
    if (size && !tile.sizes.some((x) => norm(x) === norm(size))) tile.sizes.push(size);
    if (type && !tile.types.some((x) => norm(x) === norm(type))) tile.types.push(type);
  }
  return [...tiles.values()];
}

export function tileOfService(tiles: ServiceTile[], serviceId: string) {
  return tiles.find((t) => t.services.some((s) => s.id === serviceId));
}

export function pickOfService(service: OrderFormService): TilePick {
  return variantParts(service);
}

/** Tanlangan o'lcham va turga mos xizmat; savollar to'liq javob topmagan bo'lsa — yo'q. */
export function serviceForPick(tile: ServiceTile, pick: TilePick) {
  if (tile.services.length === 1) return tile.services[0];
  if (tile.sizes.length && !pick.size) return undefined;
  if (tile.types.length && !pick.type) return undefined;
  return tile.services.find((s) => {
    const p = variantParts(s);
    return norm(p.size) === norm(pick.size) && norm(p.type) === norm(pick.type);
  });
}

/** Tugma faolmi: boshqa o'qda tanlangan qiymat bilan shunday xizmat bormi. */
export function pickAvailable(tile: ServiceTile, axis: 'size' | 'type', value: string, pick: TilePick) {
  const other = axis === 'size' ? pick.type : pick.size;
  return tile.services.some((s) => {
    const p = variantParts(s);
    const mine = axis === 'size' ? p.size : p.type;
    const theirs = axis === 'size' ? p.type : p.size;
    return norm(mine) === norm(value) && (!other || norm(theirs) === norm(other));
  });
}

/** Buyum nomi va alohida turlari (o'lchami, turi): «Gilam» + [«Oddiy»]. */
export function serviceNameParts(service: OrderFormService): { item: string; variants: string[] } {
  const item = service.itemName?.trim();
  if (!item) return { item: service.name, variants: [] };
  const { size, type } = variantParts(service);
  const variants = [size, type].map((v) => v.trim()).filter(Boolean);
  // Turi yo'q xizmatda to'liq nomi aniqroq: «Kreslo yuvish».
  return variants.length ? { item, variants } : { item: service.name, variants };
}
