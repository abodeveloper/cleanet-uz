import {
  isServiceItemKind,
  type ServiceItemKind,
} from '../settings/service-catalog';

/**
 * Mijoz telefonda aytgani: «3 ta gilam, 1 ta parda» — TAXMIN. Turi va
 * o'lchami yo'q, summaga kirmaydi, `order_items` ga yozilmaydi (aks holda
 * haydovchi kartasi «buyum olingan» deb o'ylardi). Aniq buyumlarni qabul
 * qiluvchi joyida kiritadi (egasi, 2026-12-25).
 */
export type ExpectedItem = {
  name: string;
  kind: ServiceItemKind | null;
  count: number;
};

export const EXPECTED_ITEMS_MAX = 30;
export const EXPECTED_COUNT_MAX = 99;

/** Bo'sh ro'yxat — `null` («aytilmadi»); bir xil nom ikki marta kelsa qo'shiladi. */
export function normalizeExpectedItems(
  list:
    { name: string; kind?: string | null; count: number }[] | null | undefined,
): ExpectedItem[] | null {
  const out = new Map<string, ExpectedItem>();
  for (const row of list ?? []) {
    const name = row.name.trim();
    const count = Math.floor(Number(row.count) || 0);
    if (!name || count < 1) continue;
    const key = name.toLocaleLowerCase();
    const before = out.get(key);
    out.set(key, {
      name: before?.name ?? name,
      kind: before?.kind ?? (isServiceItemKind(row.kind) ? row.kind : null),
      count: Math.min(EXPECTED_COUNT_MAX, (before?.count ?? 0) + count),
    });
  }
  return out.size ? [...out.values()] : null;
}

/** Tarixdagi farq uchun bitta matn: «Gilam: 3, Parda: 1». */
export const expectedItemsText = (
  list: ExpectedItem[] | null | undefined,
): string | null =>
  list?.length ? list.map((i) => `${i.name}: ${i.count}`).join(', ') : null;
