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

/** Buyumning O'ZI, turisiz («Ko‘rpa»): maydon, bo'lmasa taxmin. */
export function serviceBaseItemName(s: {
  name: string;
  itemName?: string | null;
}): string {
  return s.itemName?.trim() || guessItemName(s.name) || s.name;
}

/** Qavsda — ro'yxatlar vergul bilan ulanadi, «Ko‘rpa, 2 kishilik» ikki buyum bo'lib o'qilardi. */
const withVariant = (item: string, variant: string | null | undefined) =>
  variant?.trim() ? `${item} (${variant.trim()})` : item;

/**
 * Mijozga ko'rinadigan to'liq buyum nomi, turi bilan («Ko‘rpa (2 kishilik)») —
 * chek, yorliq, bot va murojaat shundan. Turi yo'q bo'lsa faqat buyum.
 */
export function serviceItemName(s: {
  name: string;
  itemName?: string | null;
  variantName?: string | null;
}): string {
  return withVariant(serviceBaseItemName(s), s.variantName);
}

/**
 * Bir buyumning turlarini yig'ish kaliti — doim O'ZBEKCHA nomdan: tarjimada
 * boshqa buyumlar bir so'z bo'lishi mumkin (Ko'rpa va Adyol — «Одеяло»).
 */
export function serviceGroupKey(s: {
  name: string;
  itemName?: string | null;
}): string {
  return dictKey(serviceBaseItemName(s));
}

export function serviceItemKind(s: {
  name: string;
  itemKind?: string | null;
}): ServiceItemKind {
  return isServiceItemKind(s.itemKind) ? s.itemKind : guessItemKind(s.name);
}

/**
 * Hisobotdagi xizmat nomi — rahbar yozmasa tizim tuzadi: «Ko‘rpa yuvish
 * (2 kishilik)». Formada kategoriya va turidan tashqari uchinchi nom
 * so'ralmasin (egasi, 2026-12-08: «adashib ketdim»).
 */
export function autoServiceName(s: {
  itemName: string;
  variantName?: string | null;
}): string {
  const item = s.itemName.trim();
  return withVariant(`${guessItemName(item) ?? item} yuvish`, s.variantName);
}

/** Nom tizim tuzganimi — kategoriya yoki turi o'zgarsa u ham ergashadi. */
export function hasAutoServiceName(s: {
  name: string;
  itemName?: string | null;
  variantName?: string | null;
}): boolean {
  return (
    dictKey(s.name) ===
    dictKey(
      autoServiceName({
        itemName: serviceBaseItemName(s),
        variantName: s.variantName,
      }),
    )
  );
}

/**
 * Xizmat matni boshqa tillarda. O'zbek kirill va yangi alifbo YO'Q —
 * ular lotin matndan avtomatik o'giriladi. Bo'sh maydon — o'zbekchasi.
 */
export type ServiceTranslation = {
  name?: string | null;
  itemName?: string | null;
  variantName?: string | null;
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
      ...(clean(r.variantName, 60) ? { variantName: clean(r.variantName, 60) } : {}),
      description: clean(r.description, 500),
    };
    if (row.name || row.itemName || row.variantName || row.description) out[lang] = row;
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
    variantName?: string | null;
    description?: string | null;
    translations?: ServiceTranslations | null;
  },
  lang: 'uz' | 'ru' | 'en',
): {
  name: string;
  /** To'liq nom, turi bilan. */
  itemName: string;
  /** Buyumning o'zi va turi alohida — turlar bitta kartada chiqadigan joyga. */
  baseItemName: string;
  variantName: string | null;
  description: string | null;
} {
  const t = lang === 'uz' ? undefined : s.translations?.[lang];
  const base = serviceBaseItemName(s);
  const baseItemName =
    t?.itemName?.trim() ||
    (lang === 'uz' ? null : dictionaryItemName(base, lang)) ||
    base;
  // Turi o'chirilgan bo'lsa eski tarjimasi ham ko'rinmaydi.
  const variantName = s.variantName?.trim()
    ? t?.variantName?.trim() || s.variantName.trim()
    : null;
  return {
    name: t?.name?.trim() || s.name,
    itemName: withVariant(baseItemName, variantName),
    baseItemName,
    variantName,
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
      'Uydagi va ofisdagi gilamlar: chang, kir va hid ichidan tozalanadi, gilam to‘liq quritilib qaytariladi. Narx gilam maydoniga qarab — sexda o‘lchangach aniq summa aytiladi.',
    translations: {
      ru: { name: 'Стирка ковров', itemName: 'Ковёр', description: 'Ковры для дома и офиса: очищаем от пыли, грязи и запаха в глубине ворса, возвращаем полностью высушенными. Цена по площади — точную сумму скажем после замера в цехе.' },
      en: { name: 'Carpet washing', itemName: 'Carpet', description: 'Carpets for home and office: dust, dirt and odour are cleaned deep in the pile, and the carpet comes back fully dried. Priced by area — the exact amount is set after measuring.' },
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
      'Yupqa, tuksiz palos va sholchalar uchun. Ular yengil, tez quriydi va rangi saqlanishiga e’tibor beriladi. Narx maydonga qarab hisoblanadi.',
    translations: {
      ru: { name: 'Стирка паласов', itemName: 'Палас', description: 'Для тонких безворсовых паласов и дорожек: они лёгкие, быстро сохнут, следим за сохранностью цвета. Цена по площади.' },
      en: { name: 'Rug washing', itemName: 'Rug', description: 'For thin flat-weave rugs and runners: light, quick to dry, with care for the colours. Priced by area.' },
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
      'Ipak, qo‘l to‘qima va nozik gilamlar uchun alohida xizmat. Qabul qilishdan oldin holati ko‘rib chiqiladi va ehtiyotkorlik bilan ishlanadi. Narx maydonga qarab.',
    translations: {
      ru: { name: 'Стирка шёлковых ковров', itemName: 'Шёлковый ковёр', description: 'Отдельная услуга для шёлковых, ручной работы и деликатных ковров: перед приёмом осматриваем состояние и работаем бережно. Цена по площади.' },
      en: { name: 'Silk carpet washing', itemName: 'Silk carpet', description: 'A separate service for silk, hand-knotted and delicate carpets: we check the condition before accepting and handle them with care. Priced by area.' },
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
      'Paxta, jun va sintepon ko‘rpalar: ichidagi chang va hid ketadi, ko‘rpa yaxshilab quritilib, toza qadoqda qaytariladi. Narx dona bo‘yicha.',
    translations: {
      ru: { name: 'Стирка одеял', itemName: 'Одеяло', description: 'Хлопковые, шерстяные и синтепоновые одеяла: уходит пыль и запах внутри, одеяло тщательно сушим и возвращаем в чистой упаковке. Цена за штуку.' },
      en: { name: 'Quilt washing', itemName: 'Quilt', description: 'Cotton, wool and synthetic quilts: dust and odour inside are removed, the quilt is dried thoroughly and returned in clean packaging. Priced per piece.' },
    },
  },
  {
    key: 'pillow',
    name: 'Yostiq yuvish',
    itemName: 'Yostiq',
    itemKind: 'quilt',
    unitType: ServiceUnitType.PIECE,
    scope: ServiceFulfillmentScope.WORKSHOP,
    description: 'Yostiqlar ichi bilan birga tozalanadi — uyquga toza va yangi hidli qaytadi. Narx dona bo‘yicha.',
    translations: {
      ru: { name: 'Стирка подушек', itemName: 'Подушка', description: 'Подушки чистим вместе с наполнителем — возвращаются свежими и чистыми. Цена за штуку.' },
      en: { name: 'Pillow washing', itemName: 'Pillow', description: 'Pillows are cleaned together with the filling and come back fresh and clean. Priced per piece.' },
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
      'Kundalik pardalar va tyullar. Ilgaklar va qisqichlarni olib bersangiz, ish tezroq bo‘ladi. Narx og‘irlik bo‘yicha — tortilgach aniq summa aytiladi.',
    translations: {
      ru: { name: 'Стирка штор', itemName: 'Шторы', description: 'Шторы и тюль. Если снимете крючки и зажимы, работа пойдёт быстрее. Цена по весу — точную сумму скажем после взвешивания.' },
      en: { name: 'Curtain washing', itemName: 'Curtains', description: 'Curtains and tulle. Removing hooks and clips beforehand speeds things up. Priced by weight — the exact amount is set after weighing.' },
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
      'Gilamni ko‘tarib olib chiqish shart emas: usta manzilingizga kelib, uni joyida tozalaydi. Katta yoki yerga mahkamlangan gilamlar uchun qulay. Narx maydonga qarab.',
    translations: {
      ru: { name: 'Стирка ковров на месте', itemName: 'Ковёр', description: 'Ковёр не нужно выносить: мастер приедет и почистит его на месте. Удобно для больших или закреплённых ковров. Цена по площади.' },
      en: { name: 'On-site carpet washing', itemName: 'Carpet', description: 'No need to carry the carpet out: a specialist comes and cleans it on site. Handy for large or fitted carpets. Priced by area.' },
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
      'Divanni olib ketish shart emas: usta uyingizga kelib, mato va o‘rindiqlarni joyida tozalaydi. Narx o‘rindiq yoki dona bo‘yicha — operator aniqlaydi.',
    translations: {
      ru: { name: 'Чистка дивана', itemName: 'Диван', description: 'Диван не нужно вывозить: мастер приедет и почистит обивку и сиденья на месте. Цена за место или за штуку — уточнит оператор.' },
      en: { name: 'Sofa cleaning', itemName: 'Sofa', description: 'No need to move the sofa: a specialist comes and cleans the upholstery and seats on site. Priced per seat or per piece — the operator will confirm.' },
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
      'Kreslo va stullar matosi joyida tozalanadi — usta manzilingizga keladi. Narx dona bo‘yicha.',
    translations: {
      ru: { name: 'Чистка кресла', itemName: 'Кресло', description: 'Обивку кресел и стульев чистим на месте — мастер приедет к вам. Цена за штуку.' },
      en: { name: 'Armchair cleaning', itemName: 'Armchair', description: 'Armchair and chair upholstery is cleaned on site — a specialist comes to you. Priced per piece.' },
    },
  },
];

export function serviceTemplate(key: string): ServiceTemplate | null {
  return SERVICE_TEMPLATES.find((t) => t.key === key) ?? null;
}
