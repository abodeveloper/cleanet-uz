/**
 * Mijoz telefonda aytgani («3 ta gilam, 1 ta parda») — TAXMIN: turi va o'lchami
 * yo'q, summaga kirmaydi. Aniq buyumlarni qabul qiluvchi joyida kiritadi
 * (egasi, 2026-12-25). Server: `common/utils/expected-items.util.ts`.
 */
import type { OrderFormService } from '../types/order.types';
import { norm } from '@/modules/services/utils/price-grid';

export type ExpectedItem = { name: string; kind?: string | null; count: number };

export const EXPECTED_COUNT_MAX = 99;

type T = (key: string, params?: Record<string, string | number>) => string;

/** «3 ta gilam, 1 ta parda». */
export const expectedItemsText = (t: T, items: ExpectedItem[] | null | undefined): string =>
  (items ?? [])
    .map((i) => t('expectedItems.entry', { count: i.count, name: i.name.toLocaleLowerCase() }))
    .join(', ');

/** Sonini qo'yish: 0 — ro'yxatdan chiqadi, tartib saqlanadi. */
export function setExpectedCount(
  list: ExpectedItem[],
  item: { name: string; kind?: string | null },
  count: number,
): ExpectedItem[] {
  const to = Math.min(EXPECTED_COUNT_MAX, Math.max(0, Math.floor(count) || 0));
  const same = (i: ExpectedItem) => norm(i.name) === norm(item.name);
  if (!to) return list.filter((i) => !same(i));
  return list.some(same)
    ? list.map((i) => (same(i) ? { ...i, count: to } : i))
    : [...list, { name: item.name, kind: item.kind ?? null, count: to }];
}

type RequestLine = {
  id: string;
  name: string;
  itemName?: string | null;
  sizes?: unknown[];
  count?: number;
  /** Kilogrammli xizmatda aytilgan dona (`count` — kilogramm). */
  pieces?: number;
};

/**
 * Kabinet yoki botdagi so'rov → taxminiy buyumlar. Mijoz turini ham tanlagan
 * («Gilam (Oddiy)»), bu yerda esa buyumning o'zi — turlari qo'shiladi. Kilogrammli
 * xizmatda `count` — KILOGRAMM, dona emas: bitta deb olinadi.
 */
export function expectedFromRequest(
  lines: RequestLine[] | null | undefined,
  services: OrderFormService[],
): ExpectedItem[] {
  return (lines ?? []).reduce<ExpectedItem[]>((list, line) => {
    const service = services.find((s) => s.id === line.id);
    const name = service?.itemName?.trim() || line.itemName?.trim() || service?.name || line.name;
    const pieces =
      service?.unitType === 'kg' ? Math.max(1, Math.round(line.pieces ?? 1)) : Math.max(line.sizes?.length ?? 0, Math.round(line.count ?? 0), 1);
    const before = list.find((i) => norm(i.name) === norm(name))?.count ?? 0;
    return setExpectedCount(list, { name, kind: service?.itemKind }, before + pieces);
  }, []);
}

/** Mijoz aytgan, lekin buyumlar ro'yxatida umuman yo'q nomlar. Son farqi aytilmaydi: u taxmin edi. */
export function expectedMissing(
  expected: ExpectedItem[] | null | undefined,
  items: { serviceId?: string }[],
  services: OrderFormService[],
): string[] {
  const entered = new Set(
    items.map((i) => {
      const s = services.find((x) => x.id === i.serviceId);
      return norm(s?.itemName?.trim() || s?.name);
    }),
  );
  return (expected ?? []).filter((e) => !entered.has(norm(e.name))).map((e) => e.name);
}
