import { toCyrillic } from './uz-cyrillic.util';

/**
 * Sheva va og'zaki yozuv → adabiy shakl. Til modeli shevani o'zi tushunadi,
 * lekin modelsiz qoidalar (`ertaga`, `olib ket`, `qil`) faqat adabiy so'zni
 * biladi: «ertan soat uchda eslat» kartasi BUGUNGA chiqardi (sheva sinovi,
 * 2026-12-25). Matn faqat QOIDALARGA shu ko'rinishda beriladi.
 *
 * Ro'yxat ataylab qisqa: faqat boshqa ma'nosi yo'q yoki deyarli yo'q so'zlar.
 * «Kesin» (kelsin / kessin), «gal» (navbat) kabilar — faqat aniq qo'shni so'z
 * bilan. Yangi so'z jonli xatodan qo'shiladi, lug'atdan emas.
 */
const WORDS: Record<string, string> = {
  // Kun va vaqt
  ertan: 'ertaga',
  ertanga: 'ertaga',
  buyun: 'bugun',
  bugin: 'bugun',
  qachan: 'qachon',
  qachonga: 'qachonga',
  // Boshqa
  yengi: 'yangi',
  kere: 'kerak',
  keremi: 'kerakmi',
  keremas: 'kerak emas',
  elli: 'ellik',
  nechpul: 'necha pul',
  nechchi: 'necha',
  // Xorazm
  galing: 'keling',
  galinglar: 'kelinglar',
  galib: 'kelib',
  galasiz: 'kelasiz',
  alib: 'olib',
  gating: 'keting',
  gatinglar: 'ketinglar',
  // Fe'l shakllari
  qomadi: 'qolmadi',
  bomadi: "bo'lmadi",
  kemadi: 'kelmadi',
  qayoqda: 'qayerda',
  qayoqqa: 'qayerga',
  qatta: 'qayerda',
  qattan: 'qayerdan',
  turipti: 'turibdi',
  bitdimi: 'tayyormi',
  qip: 'qilib',
  bomiman: "bo'lmayman",
  bosin: "bo'lsin",
  qisin: 'qilsin',
  buzulib: 'buzilib',
  buzuldi: 'buzildi',
};

const L = "(?<![\\p{L}‘’'`ʻ])";
const R = "(?![\\p{L}‘’'`ʻ])";
type Rule = [RegExp, string | ((...m: string[]) => string)];
const rule = (body: string, to: Rule[1]): Rule => [
  new RegExp(`${L}${body}${R}`, 'giu'),
  to,
];

const PRESENT: Record<string, string> = {
  tti: 'yapti',
  tdi: 'yapti',
  mman: 'yapman',
  pman: 'yapman',
  ssiz: 'yapsiz',
  ssan: 'yapsan',
  ttila: 'yaptilar',
};
/** Qisqargan o'zak: «qivoring» — qil, «tashavoring» — tashla. */
const STEM: Record<string, string> = {
  qi: 'qil',
  tasha: 'tashla',
  qo: "qo'y",
};
const stem = (s: string) => STEM[s.toLowerCase()] ?? s;

/** O'zak + istalgan qo'shimcha: «moshinani», «klientiga», «telponini». */
const NOUNS: Array<[string, string]> = [
  ['gilom', 'gilam'],
  ['(?:telpon|telfon|tilpon)', 'telefon'],
  ['(?:shopir|shofir|shofyor)', 'haydovchi'],
  ['kli[ye]?yent|klient', 'mijoz'],
];

const RULES: Rule[] = [
  ...NOUNS.map(([from, to]) =>
    rule(`(?:${from})(\\p{L}*)`, (_m, tail) => `${to}${tail}`),
  ),
  rule('moshin(a?)(\\p{L}*)', (_m, a, tail) =>
    a ? `mashina${tail}` : `mashina${tail === 'i' ? 'si' : tail}`,
  ),
  rule('гилом(\\p{L}*)', (_m, tail) => `гилам${tail}`),
  rule('телпон(\\p{L}*)', (_m, tail) => `телефон${tail}`),
  rule('мошин(?:а)?(\\p{L}*)', (_m, tail) => `машина${tail}`),
  rule('qachon bitadi', "qachon tayyor bo'ladi"),
  rule('tayyor bosa', "tayyor bo'lsa"),
  // «bir mildan oshsa» — million
  rule(
    "(\\d+|bir|ikki|uch|besh|o[‘’'`ʻ]?n)\\s+mil(dan|ga|ni)?",
    (_m, n, tail) => `${n} million${tail ?? ''}`,
  ),
  // «opketing», «obkeling», «opkeb» — olib …
  rule('[oa][bp]\\s?(ke[bt]|kel|bor|chiq)(\\p{L}*)', (_m, verb, tail) =>
    verb.toLowerCase() === 'keb' ? `olib kelib${tail}` : `olib ${verb}${tail}`,
  ),
  // «zakazni tezlatvoring» — shoshilinch qilish
  rule('tezlat(?:ib yubor|vor)?(?:ing|gin)?', 'shoshilinch qiling'),
  // «yozvoring», «qivoring» — yozing, qiling
  rule(
    "(qi|qil|yoz|tasha|tashla|ber|ayt|och|qo|jo[‘’'`ʻ]?nat|[oo]chir|eslat|biriktir|ko[‘’'`ʻ]?chir)vor(ing|gin)?",
    (_m, s) => {
      const base = stem(s);
      return /a$/i.test(base) ? `${base}ng` : `${base}ing`;
    },
  ),
  // Toshkent ko'pligi: «kelasila», «berasilami», «berila», «qivorila»
  rule('(\\p{L}{2,}a)sila(mi)?', (_m, s, q) => `${s}sizlar${q ?? ''}`),
  rule('(kel|ket|ber|qil|ol|bor|ayt)ila', (_m, s) => `${s}inglar`),
  rule('(qi|qil|yoz|ber|ayt|och)vorila', (_m, s) => `${stem(s)}inglar`),
  // «nima qivoray» — nima qilay
  rule('(qi|qil|yoz|ber|ayt|och)voray', (_m, s) => `${stem(s)}ay`),
  // «ketvordi», «ketuvdi» — ketdi
  rule(
    '(ket|kel|ber|qi|qil|yoz|tasha|tashla|ayt|och|ol)(?:vor|uv)di',
    (_m, s) => `${stem(s)}di`,
  ),
  // «kechikvotti», «kutvomman» — kechikyapti, kutyapman
  rule('(\\p{L}{2,}?)vo(ttila|tti|tdi|mman|pman|ssiz|ssan)', (_m, s, end) => {
    return `${stem(s)}${PRESENT[end.toLowerCase()]}`;
  }),
  // «chiqomiman» — chiqa olmayman
  rule(
    '(chiq|kel|bor|ol|top)omi(man|san)',
    (_m, s, who) => `${s}a olmay${who}`,
  ),
  // «borakan», «yogakan» — bor ekan, yo'q ekan
  rule('(bor|kerak|tayyor|qimmat|arzon)akan', (_m, s) => `${s} ekan`),
  rule("yo[‘’'`ʻ]?[gq]akan", "yo'q ekan"),
  // «ertaroq kesin», «ishga kesin» — kelsin (kesmoq emas)
  rule(
    '(ertaga|bugun|ertaroq|tezroq|ishga|tsexga|soat \\d{1,2}(?::\\d\\d)? (?:da|ga))\\s+kesin(lar)?',
    (_m, before, many) => `${before} kelsin${many ?? ''}`,
  ),
  // «esimga sol» — eslat
  rule(
    "(?:esimga|yodimga|esga|yodga)\\s+(?:sol|tushir)(?:ib qo[‘’'`ʻ]?y(?:ing|gin)?|ing|gin|vor|voring)?",
    'eslat',
  ),
];

const isUpper = (s: string) => /^\p{Lu}/u.test(s);
const sameCase = (from: string, to: string) =>
  isUpper(from) ? to[0].toUpperCase() + to.slice(1) : to;

const wordRule = (map: Record<string, string>): [RegExp, typeof map] => [
  new RegExp(`${L}(?:${Object.keys(map).join('|')})${R}`, 'giu'),
  map,
];
const LATIN = wordRule(WORDS);
const CYRILLIC = wordRule(
  Object.fromEntries(
    Object.entries(WORDS).map(([k, v]) => [toCyrillic(k), toCyrillic(v)]),
  ),
);

export function plainUzbek(text: string): string {
  let out = text;
  for (const [re, map] of [LATIN, CYRILLIC]) {
    out = out.replace(re, (w) => sameCase(w, map[w.toLowerCase()] ?? w));
  }
  for (const [re, to] of RULES) {
    out = out.replace(re, (...m: string[]) =>
      sameCase(m[0], typeof to === 'string' ? to : to(...m)),
    );
  }
  return out;
}
