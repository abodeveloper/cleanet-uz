import { ServiceFulfillmentScope, ServiceUnitType } from '../enums';

/**
 * Xizmat ≠ buyum. «Gilam yuvish» — XIZMAT (narx, hisobot, ish haqi),
 * «Gilam» — BUYUM (mijoz ko'radi: Kabinet, chek, yorliq). Ilgari buyum nomi
 * xizmat nomidan taxmin qilinardi («yuvish» kesilardi) va har joyda
 * turlicha chiqardi; rasm ham nomdan tanlanib «Palos», «Ipak gilam» da
 * adashardi. Endi ikkalasi xizmatning O'Z maydoni (`item_name`,
 * `item_kind`), taxmin faqat bo'sh qolgan eski yozuv uchun ZAXIRA.
 */
export const SERVICE_ITEM_KINDS = [
  'carpet',
  'quilt',
  'curtain',
  'sofa',
  'other',
] as const;
export type ServiceItemKind = (typeof SERVICE_ITEM_KINDS)[number];

export function isServiceItemKind(v: unknown): v is ServiceItemKind {
  return (
    typeof v === 'string' &&
    (SERVICE_ITEM_KINDS as readonly string[]).includes(v)
  );
}

const KIND_RULES: [RegExp, ServiceItemKind][] = [
  [/gilam|ковер|ковр|palas|palos|палас|kovr|гилам/i, 'carpet'],
  [/parda|штор|tul|tyul|парда/i, 'curtain'],
  [/divan|mebel|диван|мебел|kreslo|кресл/i, 'sofa'],
  [/ko.?rpa|odeyal|одеял|yostiq|подуш|matras|матрас|кўрпа|ёстиқ/i, 'quilt'],
];

/** Eski (maydoni bo'sh) xizmat uchun — nomdan taxmin. */
export function guessItemKind(serviceName: string | null | undefined): ServiceItemKind {
  const name = serviceName ?? '';
  return KIND_RULES.find(([re]) => re.test(name))?.[1] ?? 'other';
}

const ACTION_SUFFIX =
  /\s+(?:kimyoviy\s+tozalash|quruq\s+tozalash|yuvish|tozalash|dazmollash|ювиш|тозалаш|стирка|чистка)$/iu;

/** Eski xizmat uchun buyum nomi: «Gilam yuvish» → «Gilam». */
export function guessItemName(serviceName: string | null | undefined): string | null {
  const name = serviceName?.trim();
  if (!name) return null;
  const stripped = name.replace(ACTION_SUFFIX, '').trim();
  if (!stripped) return name;
  return stripped.charAt(0).toLocaleUpperCase('uz') + stripped.slice(1);
}

/** Mijozga ko'rinadigan buyum nomi: maydon, bo'lmasa taxmin. */
export function serviceItemName(s: {
  name: string;
  itemName?: string | null;
}): string {
  return s.itemName?.trim() || guessItemName(s.name) || s.name;
}

export function serviceItemKind(s: {
  name: string;
  itemKind?: string | null;
}): ServiceItemKind {
  return isServiceItemKind(s.itemKind) ? s.itemKind : guessItemKind(s.name);
}

/**
 * Xizmat matni boshqa tillarda. O'zbek kirill va yangi alifbo YO'Q —
 * ular lotin matndan avtomatik o'giriladi. Bo'sh maydon — o'zbekchasi.
 */
export type ServiceTranslation = {
  name?: string | null;
  itemName?: string | null;
  description?: string | null;
};
export type ServiceTranslations = { ru?: ServiceTranslation; en?: ServiceTranslation };
export const SERVICE_TRANSLATION_LANGS = ['ru', 'en'] as const;

/** Mijozdan kelgan qiymatni tozalaydi — faqat ma'lum tillar va maydonlar. */
export function sanitizeServiceTranslations(v: unknown): ServiceTranslations {
  const out: ServiceTranslations = {};
  if (!v || typeof v !== 'object') return out;
  const clean = (x: unknown, max: number) =>
    typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : null;
  for (const lang of SERVICE_TRANSLATION_LANGS) {
    const t = (v as Record<string, unknown>)[lang];
    if (!t || typeof t !== 'object') continue;
    const r = t as Record<string, unknown>;
    const row = {
      name: clean(r.name, 255),
      itemName: clean(r.itemName, 60),
      description: clean(r.description, 500),
    };
    if (row.name || row.itemName || row.description) out[lang] = row;
  }
  return out;
}

/**
 * Keng tarqalgan buyum nomlari lug'ati — tarjima KIRITILMAGAN xizmat uchun
 * (oldindan qo'shilgan yoki o'zi yozgan). Rahbar kiritgan tarjima har doim
 * ustun; lug'atda yo'q nom o'zbekcha qoladi. Kalit — kichik harf, tutuqsiz.
 */
const ITEM_DICTIONARY: Record<string, { ru: string; en: string }> = {
  gilam: { ru: 'Ковёр', en: 'Carpet' },
  palos: { ru: 'Палас', en: 'Rug' },
  palas: { ru: 'Палас', en: 'Rug' },
  'ipak gilam': { ru: 'Шёлковый ковёр', en: 'Silk carpet' },
  korpa: { ru: 'Одеяло', en: 'Quilt' },
  korpacha: { ru: 'Курпача', en: 'Kurpacha' },
  yostiq: { ru: 'Подушка', en: 'Pillow' },
  parda: { ru: 'Шторы', en: 'Curtains' },
  tyul: { ru: 'Тюль', en: 'Tulle' },
  divan: { ru: 'Диван', en: 'Sofa' },
  kreslo: { ru: 'Кресло', en: 'Armchair' },
  matras: { ru: 'Матрас', en: 'Mattress' },
  adyol: { ru: 'Одеяло', en: 'Blanket' },
  odeyal: { ru: 'Одеяло', en: 'Blanket' },
  sholcha: { ru: 'Дорожка', en: 'Runner' },
  "yumshoq mebel": { ru: 'Мягкая мебель', en: 'Upholstery' },
};

const dictKey = (v: string) =>
  v
    .toLowerCase()
    .replace(/['‘’`ʻʼ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Lug'atdagi tarjima yoki `null`. */
export function dictionaryItemName(uzName: string, lang: 'ru' | 'en'): string | null {
  return ITEM_DICTIONARY[dictKey(uzName)]?.[lang] ?? null;
}

/**
 * Mijoz tilidagi matn: shu tilda kiritilgan bo'lsa o'sha, aks holda
 * o'zbekcha (buyum nomi — maydon, bo'lmasa taxmin).
 */
export function localizedService(
  s: {
    name: string;
    itemName?: string | null;
    description?: string | null;
    translations?: ServiceTranslations | null;
  },
  lang: 'uz' | 'ru' | 'en',
): { name: string; itemName: string; description: string | null } {
  const t = lang === 'uz' ? undefined : s.translations?.[lang];
  return {
    name: t?.name?.trim() || s.name,
    itemName:
      t?.itemName?.trim() ||
      (lang === 'uz' ? null : dictionaryItemName(serviceItemName(s), lang)) ||
      serviceItemName(s),
    description: t?.description?.trim() || s.description?.trim() || null,
  };
}

/**
 * Tayyor xizmatlar — rahbar belgilab, faqat NARX va xodim haqini kiritadi.
 * Narx va tarif ATAYLAB yo'q (faqat korxonaniki). Tavsifda va'da, muddat,
 * chegirma va yuvish usuli YO'Q: AI uni mijozga aynan aytadi.
 */
export type ServiceTemplate = {
  key: string;
  name: string;
  itemName: string;
  itemKind: ServiceItemKind;
  unitType: ServiceUnitType;
  scope: ServiceFulfillmentScope;
  description: string;
  translations: ServiceTranslations;
};

export const SERVICE_TEMPLATES: ServiceTemplate[] = [
  {
    key: 'carpet',
    name: 'Gilam yuvish',
    itemName: 'Gilam',
    itemKind: 'carpet',
    unitType: ServiceUnitType.SQ_METER,
    scope: ServiceFulfillmentScope.WORKSHOP,
    description:
      'Gilam sexda yuviladi va quritiladi. Narx gilam maydoniga qarab hisoblanadi — aniq summa sexda o‘lchangandan keyin aytiladi.',
    translations: {
      ru: { name: 'Стирка ковров', itemName: 'Ковёр', description: 'Ковёр стирается и сушится в цехе. Цена считается по площади — точная сумма после замера в цехе.' },
      en: { name: 'Carpet washing', itemName: 'Carpet', description: 'The carpet is washed and dried at our workshop. The price depends on its area — the exact amount is set after measuring.' },
    },
  },
  {
    key: 'palas',
    name: 'Palos yuvish',
    itemName: 'Palos',
    itemKind: 'carpet',
    unitType: ServiceUnitType.SQ_METER,
    scope: ServiceFulfillmentScope.WORKSHOP,
    description:
      'Palos sexda yuviladi va quritiladi. Narx maydonga qarab hisoblanadi — aniq summa o‘lchangandan keyin aytiladi.',
    translations: {
      ru: { name: 'Стирка паласов', itemName: 'Палас', description: 'Палас стирается и сушится в цехе. Цена по площади — точная сумма после замера.' },
      en: { name: 'Rug washing', itemName: 'Rug', description: 'The rug is washed and dried at our workshop. The price depends on its area — the exact amount is set after measuring.' },
    },
  },
  {
    key: 'silk_carpet',
    name: 'Ipak gilam yuvish',
    itemName: 'Ipak gilam',
    itemKind: 'carpet',
    unitType: ServiceUnitType.SQ_METER,
    scope: ServiceFulfillmentScope.WORKSHOP,
    description:
      'Ipak va nozik gilamlar alohida qabul qilinadi. Narx maydonga qarab hisoblanadi — aniq summa o‘lchangandan keyin aytiladi.',
    translations: {
      ru: { name: 'Стирка шёлковых ковров', itemName: 'Шёлковый ковёр', description: 'Шёлковые и деликатные ковры принимаются отдельно. Цена по площади — точная сумма после замера.' },
      en: { name: 'Silk carpet washing', itemName: 'Silk carpet', description: 'Silk and delicate carpets are accepted separately. The price depends on area — the exact amount is set after measuring.' },
    },
  },
  {
    key: 'quilt',
    name: 'Ko‘rpa yuvish',
    itemName: 'Ko‘rpa',
    itemKind: 'quilt',
    unitType: ServiceUnitType.PIECE,
    scope: ServiceFulfillmentScope.WORKSHOP,
    description:
      'Ko‘rpa sexda yuviladi va quritiladi. Narx dona bo‘yicha.',
    translations: {
      ru: { name: 'Стирка одеял', itemName: 'Одеяло', description: 'Одеяло стирается и сушится в цехе. Цена за штуку.' },
      en: { name: 'Quilt washing', itemName: 'Quilt', description: 'The quilt is washed and dried at our workshop. Priced per piece.' },
    },
  },
  {
    key: 'pillow',
    name: 'Yostiq yuvish',
    itemName: 'Yostiq',
    itemKind: 'quilt',
    unitType: ServiceUnitType.PIECE,
    scope: ServiceFulfillmentScope.WORKSHOP,
    description: 'Yostiq sexda yuviladi va quritiladi. Narx dona bo‘yicha.',
    translations: {
      ru: { name: 'Стирка подушек', itemName: 'Подушка', description: 'Подушка стирается и сушится в цехе. Цена за штуку.' },
      en: { name: 'Pillow washing', itemName: 'Pillow', description: 'The pillow is washed and dried at our workshop. Priced per piece.' },
    },
  },
  {
    key: 'curtain',
    name: 'Parda yuvish',
    itemName: 'Parda',
    itemKind: 'curtain',
    unitType: ServiceUnitType.KG,
    scope: ServiceFulfillmentScope.WORKSHOP,
    description:
      'Parda sexda yuviladi. Narx og‘irlik bo‘yicha — aniq summa tortilgandan keyin aytiladi.',
    translations: {
      ru: { name: 'Стирка штор', itemName: 'Шторы', description: 'Шторы стираются в цехе. Цена по весу — точная сумма после взвешивания.' },
      en: { name: 'Curtain washing', itemName: 'Curtains', description: 'Curtains are washed at our workshop. Priced by weight — the exact amount is set after weighing.' },
    },
  },
  {
    key: 'carpet_on_site',
    name: 'Joyida gilam yuvish',
    itemName: 'Gilam',
    itemKind: 'carpet',
    unitType: ServiceUnitType.SQ_METER,
    scope: ServiceFulfillmentScope.ON_SITE,
    description:
      'Usta manzilingizga kelib, gilamni joyida yuvadi. Narx maydonga qarab hisoblanadi.',
    translations: {
      ru: { name: 'Стирка ковров на месте', itemName: 'Ковёр', description: 'Мастер приедет к вам и постирает ковёр на месте. Цена по площади.' },
      en: { name: 'On-site carpet washing', itemName: 'Carpet', description: 'A specialist comes to your place and washes the carpet there. The price depends on its area.' },
    },
  },
  {
    key: 'sofa',
    name: 'Divan tozalash',
    itemName: 'Divan',
    itemKind: 'sofa',
    unitType: ServiceUnitType.PIECE,
    scope: ServiceFulfillmentScope.ON_SITE,
    description:
      'Usta manzilingizga kelib, divanni joyida tozalaydi. Narx o‘rindiq yoki dona bo‘yicha — operator aniqlaydi.',
    translations: {
      ru: { name: 'Чистка дивана', itemName: 'Диван', description: 'Мастер приедет к вам и почистит диван на месте. Цена за место или за штуку — уточнит оператор.' },
      en: { name: 'Sofa cleaning', itemName: 'Sofa', description: 'A specialist comes to your place and cleans the sofa there. Priced per seat or per piece — the operator will confirm.' },
    },
  },
  {
    key: 'armchair',
    name: 'Kreslo tozalash',
    itemName: 'Kreslo',
    itemKind: 'sofa',
    unitType: ServiceUnitType.PIECE,
    scope: ServiceFulfillmentScope.ON_SITE,
    description:
      'Usta manzilingizga kelib, kresloni joyida tozalaydi. Narx dona bo‘yicha.',
    translations: {
      ru: { name: 'Чистка кресла', itemName: 'Кресло', description: 'Мастер приедет к вам и почистит кресло на месте. Цена за штуку.' },
      en: { name: 'Armchair cleaning', itemName: 'Armchair', description: 'A specialist comes to your place and cleans the armchair there. Priced per piece.' },
    },
  },
];

export function serviceTemplate(key: string): ServiceTemplate | null {
  return SERVICE_TEMPLATES.find((t) => t.key === key) ?? null;
}
