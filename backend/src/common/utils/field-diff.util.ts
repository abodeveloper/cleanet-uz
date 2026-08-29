/**
 * Buyurtma jurnalidagi o'zgarishlarning YAGONA shakli.
 *
 * Ilgari har bir chaqiruv o'zicha yozardi (biri faqat yangi qiymatni, biri
 * `before`/`after` obyektini), shuning uchun timeline ularni ko'rsata olmasdi.
 * Endi hamma joyda bitta shakl: maydon → { from, to }.
 */
export type FieldChange = { from: unknown; to: unknown };
export type FieldChanges = Record<string, FieldChange>;

/** Solishtirish uchun qiymatni bir ko'rinishga keltiradi. */
function normalize(value: unknown): unknown {
  if (value === undefined || value === '') return null;
  if (value instanceof Date) return value.toISOString();
  // Pul/o'lcham ustunlari TypeORM'dan string keladi ('50000.00'), DTO'dan
  // esa number. Solishtirishda ular bir xil deb qaralishi kerak.
  if (typeof value === 'number') return String(value);
  return value;
}

/** Obyekt/massivni tartibli JSON'ga aylantiradi (kalit tartibi ahamiyatsiz). */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

function sameValue(a: unknown, b: unknown): boolean {
  const left = normalize(a);
  const right = normalize(b);
  if (left === right) return true;
  // JSONB ustunlar (sozlama obyektlari) — mazmuni bo'yicha solishtiriladi.
  // Havola bo'yicha solishtirilsa, ikkita bir xil obyekt ham «o'zgardi» deb
  // yozilardi: jurnal soxta yozuvlar bilan to'lib ketardi.
  if (
    left !== null &&
    right !== null &&
    typeof left === 'object' &&
    typeof right === 'object'
  ) {
    return stableJson(left) === stableJson(right);
  }
  // Raqamli matnlar: '50000.00' va '50000' bir xil.
  const ln = Number(left);
  const rn = Number(right);
  if (
    typeof left === 'string' &&
    typeof right === 'string' &&
    left !== '' &&
    right !== '' &&
    !Number.isNaN(ln) &&
    !Number.isNaN(rn)
  ) {
    return ln === rn;
  }
  return false;
}

/**
 * Faqat HAQIQATAN o'zgargan maydonlarni qaytaradi.
 * `fields` berilsa — faqat shular tekshiriladi (ortiqcha ichki maydonlar
 * jurnalga tushmasin).
 */
export function diffFields(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  fields?: string[],
): FieldChanges {
  const keys = fields ?? [
    ...new Set([...Object.keys(before), ...Object.keys(after)]),
  ];
  const changes: FieldChanges = {};

  for (const key of keys) {
    const from = normalize(before[key]);
    const to = normalize(after[key]);
    if (sameValue(from, to)) continue;
    changes[key] = { from, to };
  }

  return changes;
}

/** O'zgarish bo'lmasa jurnalga yozmaslik uchun. */
export function hasChanges(changes: FieldChanges): boolean {
  return Object.keys(changes).length > 0;
}
