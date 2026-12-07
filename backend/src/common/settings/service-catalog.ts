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
  'pillow',
  'blanket',
  'mattress',
  'car_seat',
  'toy',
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
  [/o.?yinchoq|игруш|ўйинчоқ/i, 'toy'],
  [/che[xh]ol|чехол|avto.*o.?rindiq/i, 'car_seat'],
  [/parda|штор|tul|tyul|парда/i, 'curtain'],
  [/divan|mebel|диван|мебел|kreslo|кресл/i, 'sofa'],
  [/matras|матрас|to.?shak|тўшак/i, 'mattress'],
  [/yostiq|подуш|ёстиқ/i, 'pillow'],
  [/adyol|адёл|плед/i, 'blanket'],
  [/ko.?rpa|odeyal|одеял|кўрпа/i, 'quilt'],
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
  toshak: { ru: 'Тюфяк', en: 'Floor mattress' },
  'avto chexol': { ru: 'Автомобильные чехлы', en: 'Car seat covers' },
  'yumshoq oyinchoq': { ru: 'Мягкая игрушка', en: 'Soft toy' },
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
 * Tayyor kategoriyalar va ularning odatiy TURLARI — rahbar keraklisini
 * belgilab, faqat NARX va xodim haqini kiritadi (egasi, 2026-12-08: «shablonga
 * default narsalar qo'shish kerak»). Narx va tarif ATAYLAB yo'q (faqat
 * korxonaniki). Tavsifda va'da, muddat, chegirma va yuvish usuli YO'Q: AI uni
 * mijozga aynan aytadi. Turlarning BIRINCHISI — odatiysi: kategoriyada turi
 * yozilmagan xizmat bo'lsa u taklif qilinmaydi (bir narsa ikki marta bo'lardi).
 */
type CategoryTemplate = {
  key: string;
  itemName: string;
  itemKind: ServiceItemKind;
  unitType: ServiceUnitType;
  scope: ServiceFulfillmentScope;
  description: string;
  translations: ServiceTranslations;
  types: { key: string; variantName: string | null; ru: string | null; en: string | null }[];
};

const CATEGORY_TEMPLATES: CategoryTemplate[] = [
  {
    key: 'carpet',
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
    types: [
      { key: 'plain', variantName: 'Oddiy', ru: 'Обычный', en: 'Plain' },
      { key: 'shaggy', variantName: 'Qalin tukli', ru: 'С длинным ворсом', en: 'Shaggy' },
      { key: 'wool', variantName: 'Jun', ru: 'Шерстяной', en: 'Wool' },
      { key: 'silk', variantName: 'Ipak', ru: 'Шёлковый', en: 'Silk' },
      { key: 'palas', variantName: 'Palos', ru: 'Палас', en: 'Flat-weave' },
    ],
  },
  {
    key: 'carpet_on_site',
    itemName: 'Gilam',
    itemKind: 'carpet',
    unitType: ServiceUnitType.SQ_METER,
    scope: ServiceFulfillmentScope.ON_SITE,
    description:
      'Gilamni ko‘tarib olib chiqish shart emas: yuvuvchi manzilingizga kelib, uni joyida tozalaydi. Katta yoki yerga mahkamlangan gilamlar uchun qulay. Narx maydonga qarab.',
    translations: {
      ru: { name: 'Стирка ковров на месте', itemName: 'Ковёр', description: 'Ковёр не нужно выносить: мойщик приедет и почистит его на месте. Удобно для больших и закреплённых ковров. Цена по площади.' },
      en: { name: 'On-site carpet cleaning', itemName: 'Carpet', description: 'No need to carry the carpet out: the washer comes and cleans it in place. Handy for large or fitted carpets. Priced by area.' },
    },
    types: [
      { key: 'visit', variantName: 'Joyida yuvish', ru: 'На месте', en: 'On site' },
    ],
  },
  {
    key: 'curtain',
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
    types: [
      { key: 'plain', variantName: 'Oddiy', ru: 'Обычные', en: 'Plain' },
      { key: 'tulle', variantName: 'Tyul', ru: 'Тюль', en: 'Tulle' },
      { key: 'thick', variantName: 'Qalin', ru: 'Плотные', en: 'Thick' },
    ],
  },
  {
    key: 'quilt',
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
    types: [
      { key: 'single', variantName: '1 kishilik', ru: 'Односпальное', en: 'Single' },
      { key: 'double', variantName: '2 kishilik', ru: 'Двуспальное', en: 'Double' },
      { key: 'down', variantName: 'Par', ru: 'Пуховое', en: 'Down' },
      { key: 'kids', variantName: 'Bolalar uchun', ru: 'Детское', en: 'For kids' },
    ],
  },
  {
    key: 'kurpacha',
    itemName: 'Ko‘rpacha',
    itemKind: 'quilt',
    unitType: ServiceUnitType.PIECE,
    scope: ServiceFulfillmentScope.WORKSHOP,
    description:
      'Mehmonxona va xontaxta atrofiga solinadigan ko‘rpachalar: o‘tirganda yig‘ilgan chang va dog‘lar tozalanadi, paxtasi to‘liq quritiladi. Narx dona bo‘yicha.',
    translations: {
      ru: { name: 'Стирка курпачей', itemName: 'Курпача', description: 'Курпачи для гостиной и вокруг хонтахты: убираем накопившуюся пыль и пятна, наполнитель полностью просушиваем. Цена за штуку.' },
      en: { name: 'Kurpacha washing', itemName: 'Kurpacha', description: 'Seating mats for the living room and around the low table: built-up dust and stains are cleaned, and the filling is dried through. Priced per piece.' },
    },
    types: [
      { key: 'thin', variantName: 'Yupqa', ru: 'Тонкая', en: 'Thin' },
      { key: 'thick', variantName: 'Qalin', ru: 'Толстая', en: 'Thick' },
    ],
  },
  {
    key: 'toshak',
    itemName: 'To‘shak',
    itemKind: 'mattress',
    unitType: ServiceUnitType.PIECE,
    scope: ServiceFulfillmentScope.WORKSHOP,
    description:
      'Yerga solib yotiladigan paxta va jun to‘shaklar: ter hidi va chang ichidan ketadi, to‘shak namsiz holda qaytariladi. Narx dona bo‘yicha.',
    translations: {
      ru: { name: 'Стирка тюфяков', itemName: 'Тюфяк', description: 'Хлопковые и шерстяные тюфяки для сна на полу: уходит запах пота и пыль внутри, возвращаем сухими. Цена за штуку.' },
      en: { name: 'Floor mattress washing', itemName: 'Floor mattress', description: 'Cotton and wool floor mattresses: sweat odour and dust inside are removed, and they come back dry. Priced per piece.' },
    },
    types: [
      { key: 'single', variantName: '1 kishilik', ru: 'Односпальный', en: 'Single' },
      { key: 'double', variantName: '2 kishilik', ru: 'Двуспальный', en: 'Double' },
    ],
  },
  {
    key: 'pillow',
    itemName: 'Yostiq',
    itemKind: 'pillow',
    unitType: ServiceUnitType.PIECE,
    scope: ServiceFulfillmentScope.WORKSHOP,
    description:
      'Yostiqlar ichi bilan birga tozalanadi — uyquga toza va yangi hidli qaytadi. Narx dona bo‘yicha.',
    translations: {
      ru: { name: 'Стирка подушек', itemName: 'Подушка', description: 'Подушки чистим вместе с наполнителем — возвращаются свежими и чистыми. Цена за штуку.' },
      en: { name: 'Pillow washing', itemName: 'Pillow', description: 'Pillows are cleaned together with the filling and come back fresh and clean. Priced per piece.' },
    },
    types: [
      { key: 'plain', variantName: 'Oddiy', ru: 'Обычная', en: 'Plain' },
      { key: 'down', variantName: 'Par', ru: 'Пуховая', en: 'Down' },
      { key: 'bolster', variantName: 'Lo‘la', ru: 'Валик', en: 'Bolster' },
    ],
  },
  {
    key: 'blanket',
    itemName: 'Adyol',
    itemKind: 'blanket',
    unitType: ServiceUnitType.PIECE,
    scope: ServiceFulfillmentScope.WORKSHOP,
    description:
      'Yumshoq va tukli adyollar: tuki taralib, yumshoqligi va rangi saqlanishiga e’tibor beriladi. Narx dona bo‘yicha.',
    translations: {
      ru: { name: 'Стирка пледов', itemName: 'Плед', description: 'Мягкие и ворсистые пледы: ворс расчёсываем, следим за мягкостью и цветом. Цена за штуку.' },
      en: { name: 'Blanket washing', itemName: 'Blanket', description: 'Soft, fluffy blankets: the pile is brushed, with care for softness and colour. Priced per piece.' },
    },
    types: [
      { key: 'single', variantName: '1 kishilik', ru: 'Односпальный', en: 'Single' },
      { key: 'double', variantName: '2 kishilik', ru: 'Двуспальный', en: 'Double' },
      { key: 'kids', variantName: 'Bolalar uchun', ru: 'Детский', en: 'For kids' },
    ],
  },
  {
    key: 'mattress',
    itemName: 'Matras',
    itemKind: 'mattress',
    unitType: ServiceUnitType.PIECE,
    scope: ServiceFulfillmentScope.ON_SITE,
    description:
      'Matrasni olib chiqish shart emas: yuvuvchi uyingizga kelib, yuzasidagi dog‘, chang va hidni joyida tozalaydi. Narx dona bo‘yicha.',
    translations: {
      ru: { name: 'Чистка матрасов', itemName: 'Матрас', description: 'Матрас не нужно вывозить: мойщик приедет и уберёт пятна, пыль и запах на месте. Цена за штуку.' },
      en: { name: 'Mattress cleaning', itemName: 'Mattress', description: 'No need to move the mattress: the washer comes and removes stains, dust and odour in place. Priced per piece.' },
    },
    types: [
      { key: 'single', variantName: '1 kishilik', ru: 'Односпальный', en: 'Single' },
      { key: 'double', variantName: '2 kishilik', ru: 'Двуспальный', en: 'Double' },
      { key: 'kids', variantName: 'Bolalar uchun', ru: 'Детский', en: 'For kids' },
    ],
  },
  {
    key: 'car_seat',
    itemName: 'Avto chexol',
    itemKind: 'car_seat',
    unitType: ServiceUnitType.PIECE,
    scope: ServiceFulfillmentScope.WORKSHOP,
    description:
      'Mashina o‘rindig‘idan yechilgan mato chexollar: kir, dog‘ va salon hidi ketkaziladi. Chexollarni yechib bersangiz kifoya. Narx dona bo‘yicha.',
    translations: {
      ru: { name: 'Стирка автомобильных чехлов', itemName: 'Автомобильные чехлы', description: 'Снятые тканевые чехлы автомобильных сидений: убираем грязь, пятна и запах салона. Достаточно снять их заранее. Цена за штуку.' },
      en: { name: 'Car seat cover washing', itemName: 'Car seat covers', description: 'Removed fabric car seat covers: dirt, stains and cabin odour are cleaned. Just take them off beforehand. Priced per piece.' },
    },
    types: [
      { key: 'set', variantName: 'To‘liq komplekt', ru: 'Полный комплект', en: 'Full set' },
      { key: 'one', variantName: 'Bitta o‘rindiq', ru: 'Одно сиденье', en: 'One seat' },
    ],
  },
  {
    key: 'toy',
    itemName: 'Yumshoq o‘yinchoq',
    itemKind: 'toy',
    unitType: ServiceUnitType.PIECE,
    scope: ServiceFulfillmentScope.WORKSHOP,
    description:
      'Bolalar quchoqlab uxlaydigan o‘yinchoqlar: chang va kir ichidan ketadi, shakli saqlanib, to‘liq quritiladi. Narx o‘lchamiga qarab, dona bo‘yicha.',
    translations: {
      ru: { name: 'Стирка мягких игрушек', itemName: 'Мягкая игрушка', description: 'Игрушки, с которыми дети засыпают: убираем пыль и грязь внутри, сохраняем форму и полностью сушим. Цена за штуку, зависит от размера.' },
      en: { name: 'Soft toy washing', itemName: 'Soft toy', description: 'The toys children fall asleep with: dust and dirt inside are removed, the shape is kept and they are dried through. Priced per piece by size.' },
    },
    types: [
      { key: 'small', variantName: 'Kichik', ru: 'Маленькая', en: 'Small' },
      { key: 'medium', variantName: 'O‘rtacha', ru: 'Средняя', en: 'Medium' },
      { key: 'large', variantName: 'Katta', ru: 'Большая', en: 'Large' },
    ],
  },
  {
    key: 'sofa',
    itemName: 'Divan',
    itemKind: 'sofa',
    unitType: ServiceUnitType.PIECE,
    scope: ServiceFulfillmentScope.ON_SITE,
    description:
      'Divanni olib ketish shart emas: yuvuvchi uyingizga kelib, mato va o‘rindiqlarni joyida tozalaydi. Narx dona bo‘yicha — operator aniqlaydi.',
    translations: {
      ru: { name: 'Чистка диванов', itemName: 'Диван', description: 'Диван не нужно вывозить: мойщик приедет и почистит обивку и сиденья на месте. Цена за штуку — уточнит оператор.' },
      en: { name: 'Sofa cleaning', itemName: 'Sofa', description: 'No need to move the sofa: the washer comes and cleans the fabric and seats in place. Priced per piece — the operator confirms.' },
    },
    types: [
      { key: 'straight', variantName: 'To‘g‘ri', ru: 'Прямой', en: 'Straight' },
      { key: 'corner', variantName: 'Burchakli', ru: 'Угловой', en: 'Corner' },
    ],
  },
  {
    key: 'armchair',
    itemName: 'Kreslo',
    itemKind: 'sofa',
    unitType: ServiceUnitType.PIECE,
    scope: ServiceFulfillmentScope.ON_SITE,
    description:
      'Kreslo va stullar matosi joyida tozalanadi — yuvuvchi manzilingizga keladi. Narx dona bo‘yicha.',
    translations: {
      ru: { name: 'Чистка кресел', itemName: 'Кресло', description: 'Обивку кресел и стульев чистим на месте — мойщик приедет к вам. Цена за штуку.' },
      en: { name: 'Armchair cleaning', itemName: 'Armchair', description: 'Armchair and chair fabric is cleaned in place — the washer comes to you. Priced per piece.' },
    },
    types: [
      { key: 'one', variantName: null, ru: null, en: null },
    ],
  },
];

export type ServiceTemplate = Omit<CategoryTemplate, 'types'> & {
  /** Hisobotdagi nomi — `autoServiceName` (shablon o'z nomini yozmaydi). */
  name: string;
  /** Qaysi tayyor kategoriyadan — oynada birga chiqadi. */
  category: string;
  variantName: string | null;
  /** Kategoriyaning odatiy turi. */
  main: boolean;
};

export const SERVICE_TEMPLATES: ServiceTemplate[] = CATEGORY_TEMPLATES.flatMap(
  ({ types, ...c }) =>
    types.map((v, i) => ({
      ...c,
      key: `${c.key}.${v.key}`,
      category: c.key,
      name: autoServiceName({ itemName: c.itemName, variantName: v.variantName }),
      variantName: v.variantName,
      main: i === 0,
      translations: {
        ru: { ...c.translations.ru, variantName: v.ru },
        en: { ...c.translations.en, variantName: v.en },
      },
    })),
);

export function serviceTemplate(key: string): ServiceTemplate | null {
  return SERVICE_TEMPLATES.find((t) => t.key === key) ?? null;
}

/**
 * Korxonada hali YO'Q turlar. Tur alohida kategoriya bo'lib kiritilgan
 * bo'lishi ham mumkin («Palos», «Ipak gilam» — eski shablonlar) — u ham bor
 * hisoblanadi.
 */
export function missingServiceTemplates(
  existing: {
    name: string;
    itemName?: string | null;
    variantName?: string | null;
    fulfillmentScope?: ServiceFulfillmentScope;
  }[],
): ServiceTemplate[] {
  const names = new Set(existing.map((s) => dictKey(s.name)));
  const keys = new Set(existing.map(serviceGroupKey));
  return SERVICE_TEMPLATES.filter((t) => {
    const key = serviceGroupKey(t);
    const variant = dictKey(t.variantName ?? '');
    const group = existing.filter((s) => serviceGroupKey(s) === key);
    if (names.has(dictKey(t.name))) return false;
    if (variant && (keys.has(variant) || keys.has(`${variant} ${key}`))) return false;
    if (group.some((s) => dictKey(s.variantName ?? '') === variant)) return false;
    if (!t.main) return true;
    // Odatiy turi turi yozilmagan xizmatning o'zi; bajarish joyi boshqa bo'lsa — emas.
    const onSite = t.scope === ServiceFulfillmentScope.ON_SITE;
    return !group.some(
      (s) =>
        (!s.variantName?.trim() || !t.variantName) &&
        (onSite
          ? s.fulfillmentScope !== ServiceFulfillmentScope.WORKSHOP
          : s.fulfillmentScope !== ServiceFulfillmentScope.ON_SITE),
    );
  });
}
