/**
 * JOYLAR SXEMASI — buyum jismonan qo'yiladigan javonlarning ta'rifi.
 *
 * Joy ilgari erkin matn edi: har xodim o'zicha yozardi («2-qator»,
 * «2 qator», «II»), keyin buyumni izlaydigan odam qaysi yozuv qaysi javon
 * ekanini taxmin qilardi. Endi korxona javonini bir marta ta'riflaydi,
 * xodim esa tayyor joylardan BIRINI tanlaydi.
 *
 * Ikki sozlama shu modelni ulashadi (ular ajralib ketmasligi uchun bitta
 * faylda):
 * - **Qadoqlash javoni** (`companies.packaging_racks`) — matritsa yoki
 *   chiziqli bo'lishi mumkin;
 * - **Quritish joylari** (`companies.drying_locations`) va **sexdagi qabul
 *   joyi** (`companies.intake_locations`) — HAR DOIM chiziqli (ularda qavat
 *   tushunchasi yo'q) va joylarni «tezkor uchun» deb belgilash mumkin;
 * - **Ombor joylari** (`companies.warehouse_locations`) — chiziqli, lekin
 *   tezkor belgisisiz: omborda buyum ish tugagach yotadi, u yerda tezlik
 *   tushunchasi qolmagan.
 *
 * Sxema ko'rinishi:
 * - **`grid` (matritsa)** — qator × joy, kodlari A1, A2 … C4. Qator harfi
 *   ataylab: «3-2» kabi ikki raqamli kod qaysi biri qator, qaysi biri joy
 *   ekanini ko'rsatmaydi.
 * - **`linear` (chiziqli)** — bitta qatordagi joylar, kodlari A, B, C …
 *   Bunday javonda «qator» tushunchasi YO'Q, shuning uchun kodda raqam ham
 *   bo'lmaydi: «A1» deyish mavjud bo'lmagan o'lchamni o'ylab topish bo'lardi.
 *
 * **Bir joyda bir nechta buyum turishi mumkin** — joy BAND bo'lib qolmaydi,
 * tanlashda faqat nechta buyum turgani ko'rsatiladi (xodim o'zi hal qiladi:
 * sig'sa qo'yadi, sig'masa boshqasini tanlaydi).
 *
 * **Default — sozlanmagan** (`rows: 0`), ya'ni bugungi xatti-harakat: joy
 * erkin matn bo'lib qolaveradi. Sxemaning O'ZI maydonni majburiy qilmaydi —
 * majburiylik `field_rules` dan (`common/settings/field-rules.ts`).
 */

/** Sxema ko'rinishi. Saqlangan qiymatda kalit yo'q bo'lsa — `grid`. */
export const SLOT_LAYOUT_MODES = ['grid', 'linear'] as const;
export type SlotLayoutMode = (typeof SLOT_LAYOUT_MODES)[number];

export interface SlotLayout {
  /** `grid` — qator × joy (A1…C4); `linear` — bitta qator (A, B, C…). */
  mode: SlotLayoutMode;
  /**
   * `grid` da — qatorlar soni; `linear` da — JOYLAR soni.
   * Ikkalasida ham harf shu o'lchamdan chiqadi. **0 = sozlanmagan.**
   */
  rows: number;
  /** `grid` da — bir qatordagi joylar soni; `linear` da doim 1. */
  columns: number;
  /**
   * Korxona o'zi bergan nomlar («Chap devor», «Hovli»), joy tartibida.
   * Bo'sh qiymat yoki yo'q — harfi (A, B / A1, A2) qoladi. Nom — joy KODINING
   * o'zi: buyumda shu yoziladi, bandlik va tekshiruv shu bo'yicha (egasi,
   * 2026-12-09). Rad etildi: alohida «ko'rinadigan nom» + ichki harf — xodim
   * nomni aytadi, harfni emas, ikki qiymat esa chalkashtirardi.
   */
  names?: string[];
}

/** Bitta joy nomining eng ko'p uzunligi — tanlov tugmasiga sig'sin. */
export const SLOT_NAME_MAX = 12;

/** Solishtirish kaliti: registr va bo'shliq farq qilmaydi (`a1` = `A1`). */
export function slotKey(value: string | null | undefined): string {
  return (value ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
}

/** Qator/joy harf bilan belgilanadi, shuning uchun A..Z dan oshmaydi. */
export const SLOT_MAX_ROWS = 26;
/** Tanlov to'ri ekranga sig'ishi kerak — 26 ustun ham amalda ortiqcha. */
export const SLOT_MAX_COLUMNS = 26;

/** Sxema sozlanganmi (o'lcham berilgan). */
export function isSlotLayoutConfigured(
  layout?: SlotLayout | null,
): layout is SlotLayout {
  return !!layout && layout.rows > 0 && layout.columns > 0;
}

/** Chiziqli javonmi (qator tushunchasi yo'q). */
export function isLinearLayout(layout?: SlotLayout | null): boolean {
  return layout?.mode === 'linear';
}

/** Qator/joy harfi: 0 → A, 1 → B … */
export function slotRowLabel(rowIndex: number): string {
  return String.fromCharCode(65 + rowIndex);
}

/** Joy kodi: matritsada (0,0) → `A1`, chiziqlida 0 → `A`. */
export function slotCode(
  layout: SlotLayout,
  rowIndex: number,
  columnIndex = 0,
): string {
  const label = slotRowLabel(rowIndex);
  return isLinearLayout(layout) ? label : `${label}${columnIndex + 1}`;
}

/** Avtomatik harflar: matritsada A1, A2 … C4; chiziqlida A, B, C … */
export function defaultSlotCodes(layout?: SlotLayout | null): string[] {
  if (!isSlotLayoutConfigured(layout)) return [];
  const codes: string[] = [];
  for (let row = 0; row < layout.rows; row += 1) {
    for (let col = 0; col < layout.columns; col += 1) {
      codes.push(slotCode(layout, row, col));
    }
  }
  return codes;
}

/** Sxemaning barcha joylari tartib bilan — o'z nomi bo'lsa nomi, aks holda harfi. */
export function slotCodes(layout?: SlotLayout | null): string[] {
  const names = layout?.names ?? [];
  return defaultSlotCodes(layout).map((code, i) => names[i]?.trim() || code);
}

/**
 * Kiritilgan qiymatni joy kodiga keltiradi (`a1` → `A1`, `b` → `B`).
 * Sxemaga kirmasa `null` — chaqiruvchi xato beradi yoki rad etadi.
 */
export function normalizeSlotCode(
  layout: SlotLayout | null | undefined,
  value: string | null | undefined,
): string | null {
  if (!isSlotLayoutConfigured(layout)) return null;
  // O'z nomi bo'lsa shu (registr farq qilmaydi), aks holda eski harf qoidasi.
  const key = slotKey(value);
  if (key && layout.names?.length) {
    const named = slotCodes(layout).find((c) => slotKey(c) === key);
    if (named) return named;
  }
  const code = value?.trim().toUpperCase().replace(/\s+/g, '') ?? '';
  const linear = isLinearLayout(layout);
  const match = linear
    ? /^([A-Z])$/.exec(code)
    : /^([A-Z])(\d{1,2})$/.exec(code);
  if (!match) return null;
  const row = match[1].charCodeAt(0) - 65;
  const column = linear ? 0 : Number(match[2]) - 1;
  if (row < 0 || row >= layout.rows) return null;
  if (column < 0 || column >= layout.columns) return null;
  // Harfi nomlangan joyniki bo'lsa — u endi nomi bilan (harf bo'sh emas).
  const index = linear ? row : row * layout.columns + column;
  return layout.names?.[index]?.trim() ? null : slotCode(layout, row, column);
}

/**
 * Saqlashdan oldin tozalash: butun son, chegara ichida.
 * Bittasi 0 bo'lsa sxema butunlay o'chadi — «3 qator, 0 joy» joy bermaydi.
 * Chiziqli javonda ustun tushunchasi yo'q, shuning uchun u doim 1 ga
 * keltiriladi (mijoz boshqa son yuborsa ham).
 */
export function sanitizeSlotLayout(
  input: unknown,
  options: { linearOnly?: boolean } = {},
): SlotLayout {
  const fallback: SlotLayout = {
    mode: options.linearOnly ? 'linear' : 'grid',
    rows: 0,
    columns: options.linearOnly ? 1 : 0,
  };
  if (!input || typeof input !== 'object') return fallback;
  const source = input as Record<string, unknown>;
  // Kalit yo'q yoki noma'lum bo'lsa — matritsa (eski yozuvlar ham shunday).
  const mode: SlotLayoutMode = options.linearOnly
    ? 'linear'
    : SLOT_LAYOUT_MODES.includes(source.mode as SlotLayoutMode)
      ? (source.mode as SlotLayoutMode)
      : 'grid';
  const rows = clampDimension(source.rows, SLOT_MAX_ROWS);
  const columns =
    mode === 'linear' ? 1 : clampDimension(source.columns, SLOT_MAX_COLUMNS);
  if (rows === 0 || columns === 0) return fallback;
  const names = sanitizeSlotNames({ mode, rows, columns }, source.names);
  return names ? { mode, rows, columns, names } : { mode, rows, columns };
}

/**
 * Nomlar: tozalanadi, joylar sonidan ortig'i tashlanadi, harfi bilan bir xil
 * nom — bo'sh. Takror (boshqa joyning nomi yoki harfi bilan) — keyingisi
 * bo'sh qoladi: bitta kod ikki joyni ko'rsatmasin. Hammasi bo'sh — `undefined`.
 */
function sanitizeSlotNames(
  layout: SlotLayout,
  input: unknown,
): string[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const defaults = defaultSlotCodes(layout);
  const clean = defaults.map((code, i) => {
    const raw = input[i];
    const name =
      typeof raw === 'string'
        ? raw.replace(/\s+/g, ' ').trim().slice(0, SLOT_NAME_MAX).trim()
        : '';
    return slotKey(name) === slotKey(code) ? '' : name;
  });
  const used = new Set<string>();
  // Nomsiz joylarning harflari band — ular o'zgarmaydi.
  clean.forEach((name, i) => {
    if (!name) used.add(slotKey(defaults[i]));
  });
  const names = clean.map((name) => {
    if (!name) return '';
    const key = slotKey(name);
    if (used.has(key)) return '';
    used.add(key);
    return name;
  });
  return names.some(Boolean) ? names : undefined;
}

function clampDimension(value: unknown, max: number): number {
  const num = Math.floor(Number(value));
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(num, max);
}

/* ------------------------------------------------------------------ */
/* QADOQLASH JAVONI — `companies.packaging_racks`                      */
/* ------------------------------------------------------------------ */

export type PackagingRackLayout = SlotLayout;

/** Sozlanmagan korxona: sxema yo'q, javon erkin matn. */
export const PACKAGING_RACK_DEFAULT: PackagingRackLayout = {
  mode: 'grid',
  rows: 0,
  columns: 0,
};

export function sanitizePackagingRacks(input: unknown): PackagingRackLayout {
  return sanitizeSlotLayout(input);
}

export function resolvePackagingRacks(
  stored?: PackagingRackLayout | null,
): PackagingRackLayout {
  return sanitizePackagingRacks(stored);
}

/* ------------------------------------------------------------------ */
/* CHIZIQLI + «TEZKOR UCHUN» JOYLAR                                    */
/* Quritish (`drying_locations`) va sexga qabul (`intake_locations`)   */
/* ------------------------------------------------------------------ */

/**
 * Quritish javoni ham, sexdagi qabul joyi ham HAR DOIM chiziqli: ular
 * bitta qatordan iborat, qavat tushunchasi yo'q. Shuning uchun bu
 * sozlamalarda ko'rinish tanlovi ham ko'rsatilmaydi — bo'lmagan tanlovni
 * ko'rsatish chalg'itadi.
 *
 * `express` — «tezkor uchun» belgilangan joylar. Ular TAQIQLAMAYDI:
 * oddiy buyurtmani ham o'sha yerga qo'yish mumkin, shunchaki taklif
 * qilinmaydi. Tezkor (`order_type = express`) yoki shoshilinch
 * (`is_urgent`) buyurtmaga esa aynan shu joylar taklif qilinadi —
 * ikkalasi ham «bu tezroq chiqishi kerak» degani.
 */
export interface ExpressSlotLayout extends SlotLayout {
  mode: 'linear';
  express: string[];
  /**
   * Qaysi buyum turi qaysi o'ringa qo'yiladi (egasi, 2026-12-12): kalit —
   * joy kodi, qiymat — buyum nomlari («Parda»). Taqiq emas, taklif: qabul
   * oynasida shu o'rin oldindan tanlanadi. Bir nom faqat BITTA o'rinda —
   * ikkitasida bo'lsa qaysi biri taklif qilinishi noaniq.
   */
  kinds?: Record<string, string[]>;
}

export const SLOT_KIND_NAME_MAX = 60;
export const SLOT_KINDS_MAX = 30;

export const EXPRESS_SLOT_DEFAULT: ExpressSlotLayout = {
  mode: 'linear',
  rows: 0,
  columns: 1,
  express: [],
};

export function sanitizeExpressSlots(input: unknown): ExpressSlotLayout {
  const layout = sanitizeSlotLayout(input, { linearOnly: true });
  const base: ExpressSlotLayout = {
    mode: 'linear',
    rows: layout.rows,
    columns: 1,
    ...(layout.names ? { names: layout.names } : {}),
    express: [],
  };
  if (!isSlotLayoutConfigured(layout)) return base;

  const source = (input ?? {}) as Record<string, unknown>;
  // Kalit bo'yicha: belgi joyning hozirgi kodiga (nomiga) keltiriladi.
  const byKey = new Map(slotCodes(layout).map((code) => [slotKey(code), code]));
  const express = Array.isArray(source.express)
    ? [
        ...new Set(
          source.express
            .filter((code): code is string => typeof code === 'string')
            .map((code) => byKey.get(slotKey(code)))
            // Sxemadan tashqaridagi belgi saqlanmaydi: joylar soni
            // kamaytirilsa u hech qachon ko'rinmaydigan «o'lik» belgi bo'lardi.
            .filter((code): code is string => Boolean(code)),
        ),
      ].sort()
    : [];
  const kinds = sanitizeSlotKinds(source.kinds, byKey);
  return { ...base, express, ...(kinds ? { kinds } : {}) };
}

/** O'rin → buyum nomlari: sxemadagi kod, bo'sh/takror nom tashlanadi. */
function sanitizeSlotKinds(
  input: unknown,
  byKey: Map<string, string>,
): Record<string, string[]> | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return;
  const seen = new Set<string>();
  const out: Record<string, string[]> = {};
  for (const [raw, names] of Object.entries(input as Record<string, unknown>)) {
    const code = byKey.get(slotKey(raw));
    if (!code || !Array.isArray(names)) continue;
    const kept: string[] = [];
    for (const name of names) {
      if (typeof name !== 'string') continue;
      const clean = name
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, SLOT_KIND_NAME_MAX);
      const key = clean.toLocaleLowerCase('uz');
      if (!clean || seen.has(key)) continue;
      seen.add(key);
      kept.push(clean);
      if (kept.length >= SLOT_KINDS_MAX) break;
    }
    if (kept.length) out[code] = [...(out[code] ?? []), ...kept];
  }
  return Object.keys(out).length ? out : undefined;
}

export function resolveExpressSlots(
  stored?: ExpressSlotLayout | null,
): ExpressSlotLayout {
  return sanitizeExpressSlots(stored);
}

/** Joy «tezkor uchun» belgilanganmi. */
export function isExpressSlot(
  layout: ExpressSlotLayout | null | undefined,
  code: string | null | undefined,
): boolean {
  const value = slotKey(code);
  if (!value) return false;
  return (layout?.express ?? []).some((c) => slotKey(c) === value);
}

/* ------------------------------------------------------------------ */
/* OMBOR JOYLARI — `companies.warehouse_locations`                     */
/* ------------------------------------------------------------------ */

/**
 * Ombor javoni ham chiziqli (A, B, C …), lekin unda «tezkor uchun»
 * belgisi YO'Q va bu ataylab: tezkorlik ishning TEZLIGI haqida, ombor
 * esa buyum ish tugagach yotadigan joy — u yerda tezlik tushunchasi
 * qolmagan (mijoz kelguncha kutadi).
 */
export type WarehouseLocationLayout = SlotLayout;

export const WAREHOUSE_LOCATION_DEFAULT: WarehouseLocationLayout = {
  mode: 'linear',
  rows: 0,
  columns: 1,
};

export function sanitizeWarehouseLocations(
  input: unknown,
): WarehouseLocationLayout {
  return sanitizeSlotLayout(input, { linearOnly: true });
}

export function resolveWarehouseLocations(
  stored?: WarehouseLocationLayout | null,
): WarehouseLocationLayout {
  return sanitizeWarehouseLocations(stored);
}
