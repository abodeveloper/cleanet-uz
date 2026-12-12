/**
 * JOYLAR SXEMASI — buyum qo'yiladigan javonlarning ta'rifi (backend
 * katalogining oynasi: `common/settings/slot-layouts.ts`).
 *
 * Ikki sozlama shu modelni ulashadi:
 * - **Qadoqlash javoni** — matritsa (A1…C4) yoki chiziqli (A, B, C…);
 * - **Quritish joylari** — HAR DOIM chiziqli, joylarni «tezkor uchun» deb
 *   belgilash mumkin.
 *
 * Sxema sozlanmagan bo'lsa (`rows: 0`) joy avvalgidek erkin matn.
 * Bu fayl UI'ga bog'lanmaydi — mobil ham shu mantiqni ishlatadi.
 */

export const SLOT_LAYOUT_MODES = ['grid', 'linear'] as const;
export type SlotLayoutMode = (typeof SLOT_LAYOUT_MODES)[number];

export interface SlotLayout {
  mode: SlotLayoutMode;
  /** `grid` da — qatorlar soni; `linear` da — JOYLAR soni. */
  rows: number;
  /** `grid` da — bir qatordagi joylar; `linear` da doim 1. */
  columns: number;
  /**
   * Korxona bergan nomlar («Hovli», «Chap devor») joy tartibida; bo'shi —
   * harfi. Nom joy KODINING o'zi (backend `slotCodes` bilan bir xil).
   */
  names?: string[];
}

/** Bitta joy nomining eng ko'p uzunligi (backend `SLOT_NAME_MAX`). */
export const SLOT_NAME_MAX = 12;

/** Solishtirish kaliti: registr va bo'shliq farq qilmaydi (backend `slotKey`). */
export function slotKey(value: string | null | undefined): string {
  return (value ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
}

/** Bitta joy: kod va hozir shu yerda turgan buyumlar soni. */
export interface SlotOccupancy {
  code: string;
  itemCount: number;
}

/** `GET /orders/packaging-racks` va `/orders/drying-locations` javobi. */
export interface SlotMap extends SlotLayout {
  slots: SlotOccupancy[];
  /**
   * Sxemadan tashqarida qolgan, lekin hali buyum turgan joylar (javon
   * kichraytirilgan, rejim almashtirilgan yoki sxemagacha erkin matn
   * yozilgan). Tanlashda ko'rinmaydi, lekin ro'yxatdan yo'qolmaydi.
   */
  outside: SlotOccupancy[];
  /** Quritish joylarida — «tezkor uchun» belgilangan kodlar. */
  express?: string[];
  /** Qabul joyida — o'rin kodi → shu yerga qo'yiladigan buyumlar. */
  kinds?: Record<string, string[]>;
}

export const SLOT_MAX_ROWS = 26;
export const SLOT_MAX_COLUMNS = 26;

export function isSlotLayoutConfigured(layout?: SlotLayout | null): boolean {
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

/** Avtomatik harflar, tartib bilan (A, B … / A1, A2 …). */
export function defaultSlotCodes(layout?: SlotLayout | null): string[] {
  if (!isSlotLayoutConfigured(layout) || !layout) return [];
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

/** Joylar bandlik soni bilan, tekis ro'yxat — chiziqli javon shu ko'rinishda. */
export function slotList(map?: SlotMap | null): SlotOccupancy[] {
  if (!isSlotLayoutConfigured(map) || !map) return [];
  const byCode = new Map(map.slots.map((slot) => [slotKey(slot.code), slot]));
  return slotCodes(map).map(
    (code) => byCode.get(slotKey(code)) ?? { code, itemCount: 0 },
  );
}

/**
 * Matritsani qator-qator ajratadi — tanlov to'rini chizish uchun.
 * Chiziqli javonda qator yo'q, shuning uchun bo'sh massiv qaytadi
 * (u `slotList` bilan chiziladi).
 */
export function slotRows(map?: SlotMap | null): SlotOccupancy[][] {
  if (!isSlotLayoutConfigured(map) || !map || isLinearLayout(map)) return [];
  const flat = slotList(map);
  return Array.from({ length: map.rows }, (_, row) =>
    flat.slice(row * map.columns, (row + 1) * map.columns),
  );
}

/**
 * Tanlangan qiymat sxemada bormi. Yo'q bo'lsa u ESKI joy — o'chirilmaydi,
 * tanlov ostida alohida ko'rsatiladi (buyum jismonan o'sha yerda turibdi).
 */
export function isKnownSlot(
  map: SlotMap | null | undefined,
  value: string | null | undefined,
): boolean {
  const code = slotKey(value);
  if (!code || !isSlotLayoutConfigured(map)) return false;
  return slotCodes(map).some((c) => slotKey(c) === code);
}

/** Joy «tezkor uchun» belgilanganmi (faqat quritish joylarida). */
export function isExpressSlot(
  map: SlotMap | null | undefined,
  code: string | null | undefined,
): boolean {
  const value = slotKey(code);
  if (!value) return false;
  return (map?.express ?? []).some((c) => slotKey(c) === value);
}

/**
 * Tezkor buyurtmaga taklif qilinadigan quritish joyi — «tezkor uchun»
 * belgilanganlaridan ENG BO'SHI.
 *
 * Birinchisini berish tezkor joylarni navbat bilan to'ldirmaydi: hamma
 * buyum A ga yig'ilib, B–C bo'sh turgan bo'lardi. Teng bo'lganda kod
 * tartibi (barqaror — bir xil holatda taklif sakramaydi).
 */
export function suggestExpressSlot(map?: SlotMap | null): string {
  const express = new Set((map?.express ?? []).map(slotKey));
  if (!express.size) return '';
  const candidates = slotList(map).filter((slot) => express.has(slotKey(slot.code)));
  if (!candidates.length) return '';
  return candidates.reduce((best, slot) =>
    slot.itemCount < best.itemCount ? slot : best,
  ).code;
}
