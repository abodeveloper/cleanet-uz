/**
 * SEXDAGI JOY HUDUDLARI — bitta bosqich (qabul, quritish, qadoqlash javoni)
 * uchun bitta jismoniy joy: o'z nomi, majburiyligi va joylar sxemasi.
 *
 * Har yuvish bo'limi har bosqichda hudud tanlaydi yoki «so'ralmaydi»: ikki
 * bo'lim bir hududni tanlasa — umumiy joy, har biri o'zinikini — alohida
 * (egasi, 2026-12-09; docs/agents/workshop/physical-slots.md «place areas»).
 * Rad etilgan: har bo'limga alohida sxema + «umumiy qilish» tugmasi — ikki
 * tushuncha bo'lardi va «ikkitasi umumiy, uchinchisi alohida» sig'masdi.
 *
 * «Umumiy» hudud (`DEFAULT_AREA_ID`) alohida saqlanmaydi: u korxonaning
 * hozirgi sozlamasining o'zi (`intake_locations` / `drying_locations` /
 * `packaging_racks` + `field_rules`). Shuning uchun hudud qo'shilmaguncha
 * hech narsa o'zgarmaydi va muzlatilgan mobil ilova shu hududga yozadi.
 */
import {
  COMPANY_FIELDS,
  resolveFieldMode,
  FIELD_MODES,
  type CompanyFieldCode,
  type CompanyFieldRules,
  type FieldMode,
} from './field-rules';
import {
  resolveExpressSlots,
  resolvePackagingRacks,
  sanitizeExpressSlots,
  sanitizePackagingRacks,
  type ExpressSlotLayout,
  type PackagingRackLayout,
} from './slot-layouts';

export const PLACE_STAGES = ['intake', 'drying', 'rack'] as const;
export type PlaceStage = (typeof PLACE_STAGES)[number];

/** Korxonaning hozirgi sozlamasi — hamma bo'lim boshida shuni ishlatadi. */
export const DEFAULT_AREA_ID = 'default';
/** Bo'limda bu bosqichda joy so'ralmaydi. */
export const AREA_NOT_ASKED = 'none';
export const PLACE_AREAS_MAX = 10;
export const PLACE_AREA_NAME_MAX = 40;

export type StageLayout<S extends PlaceStage> = S extends 'rack'
  ? PackagingRackLayout
  : ExpressSlotLayout;

export interface PlaceArea<S extends PlaceStage = PlaceStage> {
  id: string;
  name: string;
  mode: FieldMode;
  layout: StageLayout<S>;
}

/** `companies.place_areas` — «Umumiy»dan tashqari hududlar. */
export type StoredPlaceAreas = { [S in PlaceStage]?: PlaceArea<S>[] };

/** Bo'limning tanlovi: hudud id'si yoki `none`; yo'q kalit — «Umumiy». */
export type LinePlaces = Partial<Record<PlaceStage, string>>;

/** `companies.wash_lines` qatori. */
export interface WashLine {
  id: string;
  name: string;
  places?: LinePlaces;
  /** Shu bo'lim buyumlarining quritish vaqti; yo'q — korxona bo'yicha. */
  dryingHours?: number | null;
}

export const STAGE_FIELD: Record<PlaceStage, CompanyFieldCode> = {
  intake: COMPANY_FIELDS.INTAKE_LOCATION,
  drying: COMPANY_FIELDS.DRYING_LOCATION,
  rack: COMPANY_FIELDS.PACKAGING_RACK,
};

export function sanitizeStageLayout<S extends PlaceStage>(
  stage: S,
  input: unknown,
): StageLayout<S> {
  return (
    stage === 'rack'
      ? sanitizePackagingRacks(input)
      : sanitizeExpressSlots(input)
  ) as StageLayout<S>;
}

export function cleanAreaName(input: unknown): string {
  return typeof input === 'string'
    ? input.replace(/\s+/g, ' ').trim().slice(0, PLACE_AREA_NAME_MAX)
    : '';
}

const sameName = (a: string, b: string) =>
  a.toLocaleLowerCase('uz') === b.toLocaleLowerCase('uz');

/** Bazadagi JSON — buzuq yozuv tashlanadi, nom va id takrorlanmaydi. */
export function sanitizePlaceAreas(input: unknown): StoredPlaceAreas {
  const source = (input && typeof input === 'object' ? input : {}) as Record<
    string,
    unknown
  >;
  const out: StoredPlaceAreas = {};
  for (const stage of PLACE_STAGES) {
    const rows = Array.isArray(source[stage]) ? source[stage] : [];
    const kept: PlaceArea[] = [];
    for (const raw of rows as Record<string, unknown>[]) {
      if (!raw || typeof raw !== 'object') continue;
      const id = typeof raw.id === 'string' ? raw.id.trim() : '';
      const name = cleanAreaName(raw.name);
      if (!id || id === DEFAULT_AREA_ID || id === AREA_NOT_ASKED || !name)
        continue;
      if (kept.some((a) => a.id === id || sameName(a.name, name))) continue;
      kept.push({
        id,
        name,
        mode: FIELD_MODES.includes(raw.mode as FieldMode)
          ? (raw.mode as FieldMode)
          : 'required',
        layout: sanitizeStageLayout(stage, raw.layout),
      });
      if (kept.length >= PLACE_AREAS_MAX) break;
    }
    if (kept.length) (out as Record<string, PlaceArea[]>)[stage] = kept;
  }
  return out;
}

/** Korxonadan hudud o'qish uchun kerakli maydonlar. */
export interface PlaceAreaSource {
  fieldRules?: CompanyFieldRules | null;
  intakeLocations?: ExpressSlotLayout | null;
  dryingLocations?: ExpressSlotLayout | null;
  packagingRacks?: PackagingRackLayout | null;
  placeAreas?: StoredPlaceAreas | null;
}

/** «Umumiy» hudud — korxonaning hozirgi sozlamasi. Nomi ekranda tarjima qilinadi. */
export function defaultArea<S extends PlaceStage>(
  stage: S,
  company: PlaceAreaSource,
): PlaceArea<S> {
  const layout =
    stage === 'rack'
      ? resolvePackagingRacks(company.packagingRacks)
      : resolveExpressSlots(
          stage === 'intake'
            ? company.intakeLocations
            : company.dryingLocations,
        );
  return {
    id: DEFAULT_AREA_ID,
    name: 'Umumiy',
    mode: resolveFieldMode(STAGE_FIELD[stage], company.fieldRules),
    layout: layout as StageLayout<S>,
  };
}

/** Bosqichning hamma hududi: birinchisi doim «Umumiy». */
export function stageAreas<S extends PlaceStage>(
  stage: S,
  company: PlaceAreaSource,
): PlaceArea<S>[] {
  const extra = (sanitizePlaceAreas(company.placeAreas)[stage] ??
    []) as PlaceArea<S>[];
  return [defaultArea(stage, company), ...extra];
}

/** Bo'limning tanlovi — noma'lum yoki o'chirilgan hudud «Umumiy»ga qaytadi. */
export function sanitizeLinePlaces(
  input: unknown,
  company: PlaceAreaSource,
): LinePlaces {
  const source = (input && typeof input === 'object' ? input : {}) as Record<
    string,
    unknown
  >;
  const out: LinePlaces = {};
  for (const stage of PLACE_STAGES) {
    const value = source[stage];
    if (typeof value !== 'string' || value === DEFAULT_AREA_ID) continue;
    if (
      value === AREA_NOT_ASKED ||
      stageAreas(stage, company).some((a) => a.id === value)
    ) {
      out[stage] = value;
    }
  }
  return out;
}

/**
 * Bo'lim shu bosqichda qaysi hududni ishlatadi. `null` — joy so'ralmaydi.
 * Bo'limsiz buyum va o'chirilgan bo'lim — «Umumiy».
 */
export function areaForLine<S extends PlaceStage>(
  stage: S,
  company: PlaceAreaSource,
  line: { places?: LinePlaces | null } | null | undefined,
): PlaceArea<S> | null {
  const choice = line?.places?.[stage];
  if (choice === AREA_NOT_ASKED) return null;
  const areas = stageAreas(stage, company);
  return areas.find((a) => a.id === choice) ?? areas[0];
}
