/**
 * Korxona sozlaydigan «jismoniy joy» maydonlari.
 *
 * Buyum jarayonning uch nuqtasida qo'lma-qo'l o'tadi va har birida «qayerga
 * qo'yildi» degan savol tug'iladi. Lekin bu hamma korxonaga kerak emas:
 * kichik sexda hamma narsa ko'z oldida turadi, kattasida esa joysiz buyumni
 * topib bo'lmaydi. Shuning uchun har bir maydonning rejimi sozlanadi.
 *
 * Default: sexdagi joy — off (yangi maydon; eski oqimni majburlamasin),
 * quritish/javon/ombor — required (bugungi xatti-harakat).
 */
export const COMPANY_FIELDS = {
  /** Sexga qabulda: buyurtma sexning qaysi joyiga qo'yildi (buyurtma darajasida). */
  INTAKE_LOCATION: 'intake_location',
  /** Qadoqlash yakunida: buyum qaysi javonga qo'yildi (buyum darajasida). */
  PACKAGING_RACK: 'packaging_rack',
  /** Yuvish tugagach: buyum quritishga qayerga qo'yildi (buyum darajasida). */
  DRYING_LOCATION: 'drying_location',
  /** Omborga joylashtirishda: buyurtma omborning qaysi joyida (buyurtma darajasida). */
  WAREHOUSE_LOCATION: 'warehouse_location',
} as const;

export type CompanyFieldCode =
  (typeof COMPANY_FIELDS)[keyof typeof COMPANY_FIELDS];

/** O'chirilgan — maydon umuman ko'rinmaydi; ixtiyoriy; majburiy. */
export const FIELD_MODES = ['off', 'optional', 'required'] as const;
export type FieldMode = (typeof FIELD_MODES)[number];

export const COMPANY_FIELD_DEFAULTS: Record<CompanyFieldCode, FieldMode> = {
  [COMPANY_FIELDS.INTAKE_LOCATION]: 'off',
  [COMPANY_FIELDS.DRYING_LOCATION]: 'required',
  [COMPANY_FIELDS.PACKAGING_RACK]: 'required',
  [COMPANY_FIELDS.WAREHOUSE_LOCATION]: 'required',
};

export const COMPANY_FIELD_CODES = Object.keys(
  COMPANY_FIELD_DEFAULTS,
) as CompanyFieldCode[];

/** Korxona sozlamasi: maydon kodi → rejim. Kalit yo'q bo'lsa — default. */
export type CompanyFieldRules = Partial<Record<CompanyFieldCode, FieldMode>>;

export function resolveFieldMode(
  field: CompanyFieldCode,
  stored?: CompanyFieldRules | null,
): FieldMode {
  const mode = stored?.[field];
  return mode && FIELD_MODES.includes(mode)
    ? mode
    : COMPANY_FIELD_DEFAULTS[field];
}

export function resolveAllFieldModes(
  stored?: CompanyFieldRules | null,
): Record<CompanyFieldCode, FieldMode> {
  return COMPANY_FIELD_CODES.reduce(
    (acc, code) => {
      acc[code] = resolveFieldMode(code, stored);
      return acc;
    },
    {} as Record<CompanyFieldCode, FieldMode>,
  );
}

/** Saqlashdan oldin tozalash: noma'lum maydon va noto'g'ri rejim tashlanadi. */
export function sanitizeFieldRules(input: unknown): CompanyFieldRules {
  if (!input || typeof input !== 'object') return {};
  const source = input as Record<string, unknown>;
  const result: CompanyFieldRules = {};

  for (const code of COMPANY_FIELD_CODES) {
    const value = source[code];
    if (typeof value !== 'string') continue;
    if (!FIELD_MODES.includes(value as FieldMode)) continue;
    result[code] = value as FieldMode;
  }

  return result;
}

/**
 * Kiritilgan qiymatni rejim bo'yicha tekshiradi va saqlanadigan holatga keltiradi.
 * `off` — qiymat butunlay e'tiborsiz (mijoz yuborsa ham saqlanmaydi).
 * Majburiy bo'lib bo'sh kelsa — `null` emas, xato kerak (chaqiruvchi hal qiladi).
 */
export function normalizeFieldValue(
  mode: FieldMode,
  value: string | null | undefined,
): { ok: boolean; value: string | null } {
  if (mode === 'off') return { ok: true, value: null };
  const trimmed = value?.trim() || '';
  if (!trimmed) {
    return { ok: mode !== 'required', value: null };
  }
  return { ok: true, value: trimmed.slice(0, 50) };
}
