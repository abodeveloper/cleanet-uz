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
 *
 * 2026-12-09 (egasi, maket `docs/mockups/2026-12-09-joylar-v2.png`):
 * - hududni o'chirib qo'yish mumkin (`active: false`) — masalan «Qishki
 *   quritish» yozda. O'chirilgan hudud taklif qilinmaydi va unga yangi buyum
 *   yozilmaydi; ichidagi buyumlar joyida qoladi. O'chirish = yo'qotish emas.
 * - quritish va javonda bo'lim BIR NECHTA hududni belgilaydi (tartib —
 *   taklif tartibi). Qabulda bitta: qabul oynasi hudud bo'yicha guruhlaydi,
 *   bo'limda ikki qabul joyi bo'lsa guruh noaniq bo'lib qolardi.
 * - bo'limning hamma hududi o'chirilsa — «Umumiy» (bo'lim joysiz qolmaydi).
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
  /** `false` — o'chirib qo'yilgan; yo'q — ishlatilmoqda. «Umumiy» doim ishlatiladi. */
  active?: boolean;
}

/** `companies.place_areas` — «Umumiy»dan tashqari hududlar. */
export type StoredPlaceAreas = { [S in PlaceStage]?: PlaceArea<S>[] };

/**
 * Bo'limning tanlovi: qabulda hudud id'si yoki `none`; quritish/javonda id'lar
 * ro'yxati (tartib — taklif tartibi) yoki `['none']`. Yo'q kalit — «Umumiy».
 * Eski yozuvda quritish/javon ham bitta satr — o'qishda ro'yxatga keltiriladi.
 */
export type LinePlaces = Partial<Record<PlaceStage, string | string[]>>;

/** Bo'lim bir nechta hudud belgilay oladigan bosqichlar. */
export const MULTI_PLACE_STAGES: readonly PlaceStage[] = ['drying', 'rack'];

/**
 * Bo'limda «bir xodim bir nechta vazifani bajara oladimi».
 * `separate` — yuvish va qadoqlash turli odamlar (kichik sexda ham sifat
 * nazorati); `anyone` — bir kishi hammasini qiladi (kichik sex uchun mos).
 * `null`/yo'q — korxona defaulti (`Company.defaultWorkPolicy`) qo'llaniladi.
 */
export type MultiJobPolicy = 'separate' | 'anyone';

/** `companies.wash_lines` qatori. */
export interface WashLine {
  id: string;
  name: string;
  places?: LinePlaces;
  /** Bo'lim bo'yicha ko'p vazifali siyosat; `null` — korxona defaulti. */
  multiJobPolicy?: MultiJobPolicy | null;
  // Quritish vaqti bo'limda EMAS — buyum turida (`Service.dryingMinutes`):
  // bir bo'limga gilam ham, ko'rpa ham tushadi, ular bir xil qurimaydi.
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
        ...(raw.active === false ? { active: false } : {}),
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

/** Saqlangan tanlov → id'lar ro'yxati (eski bitta satr ham). Bo'sh — «Umumiy». */
export function linePlaceIds(
  stage: PlaceStage,
  line: { places?: LinePlaces | null } | null | undefined,
): string[] {
  const raw = line?.places?.[stage];
  const ids = (
    Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : []
  ).filter((v): v is string => typeof v === 'string' && v.length > 0);
  return MULTI_PLACE_STAGES.includes(stage) ? ids : ids.slice(0, 1);
}

/**
 * Bo'limning tanlovi tozalanadi: noma'lum hudud tashlanadi, `none` yolg'iz
 * qoladi, faqat «Umumiy» bo'lsa kalit yozilmaydi. O'chirib qo'yilgan hudud
 * belgisi SAQLANADI — hudud qayta yoqilsa bo'lim uni yana o'zi ishlatadi.
 */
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
    const known = new Set(stageAreas(stage, company).map((a) => a.id));
    const ids = [
      ...new Set(
        linePlaceIds(stage, { places: { [stage]: source[stage] as never } }),
      ),
    ];
    if (ids.includes(AREA_NOT_ASKED)) {
      out[stage] = MULTI_PLACE_STAGES.includes(stage)
        ? [AREA_NOT_ASKED]
        : AREA_NOT_ASKED;
      continue;
    }
    const kept = ids.filter((id) => known.has(id));
    if (!kept.length || (kept.length === 1 && kept[0] === DEFAULT_AREA_ID)) {
      continue;
    }
    out[stage] = MULTI_PLACE_STAGES.includes(stage) ? kept : kept[0];
  }
  return out;
}

/**
 * Bo'lim shu bosqichda ishlatadigan hududlar, taklif tartibida. `null` — joy
 * so'ralmaydi. O'chirib qo'yilgan hudud tashlanadi; hech biri qolmasa —
 * «Umumiy». Bo'limsiz buyum va o'chirilgan bo'lim — «Umumiy».
 */
export function areasForLine<S extends PlaceStage>(
  stage: S,
  company: PlaceAreaSource,
  line: { places?: LinePlaces | null } | null | undefined,
): PlaceArea<S>[] | null {
  const ids = linePlaceIds(stage, line);
  if (ids.includes(AREA_NOT_ASKED)) return null;
  const areas = stageAreas(stage, company);
  const picked = ids
    .map((id) => areas.find((a) => a.id === id))
    .filter((a): a is PlaceArea<S> => Boolean(a) && a!.active !== false);
  return picked.length ? picked : [areas[0]];
}

/**
 * Quritish joyi buyum TURIGA ham qaraydi: bo'lim «joy so'ralmasin» desa ham,
 * turi quriydigan ho'l buyum qayerdadir osilib turadi. Ilgari xodim «quritishga
 * qo'yaman» der, qayerga — so'ralmasdi va karta eski qabul joyini ko'rsatardi
 * (egasi, 2026-12-22). Shunda «Umumiy» joyi IXTIYORIY so'raladi: taqiq emas,
 * chunki bo'limda savolni egasi o'zi o'chirgan.
 */
export function dryingAreasFor(
  company: PlaceAreaSource,
  line: { places?: LinePlaces | null } | null | undefined,
  dries: boolean,
): PlaceArea<'drying'>[] | null {
  const areas = areasForLine('drying', company, line);
  if (areas || !dries) return areas;
  const common = stageAreas('drying', company)[0];
  return common.mode === 'off' ? null : [{ ...common, mode: 'optional' }];
}

/** Birinchi (asosiy) hudud — qabul va bitta hudud kerak bo'lgan joylar uchun. */
export function areaForLine<S extends PlaceStage>(
  stage: S,
  company: PlaceAreaSource,
  line: { places?: LinePlaces | null } | null | undefined,
): PlaceArea<S> | null {
  return areasForLine(stage, company, line)?.[0] ?? null;
}

/** Buyumning uch joyidagi hudud nomi (`placeAreaNames`). */
export interface PlaceAreaNames {
  intakeAreaName: string | null;
  dryingAreaName: string | null;
  rackAreaName: string | null;
}

/**
 * Buyum joylari yonida chiqadigan hudud nomlari — «Nozik qabuli · C». Ikki
 * hududda ham «C» bo'ladi, faqat kod esa buyumni noto'g'ri joydan izlatadi.
 * «Umumiy» — `null`: yolg'iz kod avvalgidek umumiy joyni bildiradi.
 */
export function placeAreaNames(
  company: PlaceAreaSource,
  item: {
    intakeAreaId?: string | null;
    dryingAreaId?: string | null;
    rackAreaId?: string | null;
  },
): PlaceAreaNames {
  const stored = sanitizePlaceAreas(company.placeAreas);
  const nameOf = (stage: PlaceStage, id: string | null | undefined) =>
    (id &&
      (stored[stage] as PlaceArea[] | undefined)?.find((a) => a.id === id)
        ?.name) ||
    null;
  return {
    intakeAreaName: nameOf('intake', item.intakeAreaId),
    dryingAreaName: nameOf('drying', item.dryingAreaId),
    rackAreaName: nameOf('rack', item.rackAreaId),
  };
}
