/**
 * Odam AYTGAN vaqtni `action-when.ts` tushunadigan ko'rinishga keltiradi.
 * Ovoz «soat 1 larda» ni «1:00 larda» deb yozadi, tsexda «tushlik» emas,
 * «obed» deyiladi. Ilgari «ertaga obedga soat 1:00 da» — tungi 01:00 bo'lib
 * kartaga tushardi (owner, 2026-12-25). Bitta joyda: eslatma, qo'ng'iroq,
 * buyurtma vaqti hammasi shundan o'tadi.
 */
const L = '(?<![\\p{L}\\d])';
const R = '(?![\\p{L}\\d])';
const AP = "[‘'`’ʻ]?";
const u = (src: string) => new RegExp(src, 'giu');

const HOURS: Record<string, number> = {
  bir: 1,
  ikki: 2,
  uch: 3,
  tort: 4,
  besh: 5,
  olti: 6,
  yetti: 7,
  sakkiz: 8,
  toqqiz: 9,
  on: 10,
  onbir: 11,
  onikki: 12,
};
const HOUR_WORD = `o${AP}n\\s*(?:bir|ikki)|bir|ikki|uch|to${AP}rt|besh|olti|yetti|sakkiz|to${AP}qqiz|o${AP}n`;
const hourOf = (w: string) =>
  HOURS[w.toLowerCase().replace(/[‘'`’ʻ\s]/g, '')] ?? null;

const NOON_WORD = `(?:obed|abed|tushlik|peshin)`;
const PART_WORD =
  '(?:tushda|tushki|kunduzi|kunduzgi|kechqurun|kechki|kechga|kechasi|tunda|ertalab|ertalabki)';

/** Tun ANIQ aytilgan — «soat 1» 13:00 ga ko'chirilmaydi. */
const NIGHT = u(
  `${L}(?:kechasi|tunda|tungi|yarim tun\\p{L}*|ночью|ночи|at night)${R}`,
);
export const saysNight = (text: string): boolean => {
  NIGHT.lastIndex = 0;
  return NIGHT.test(text);
};

const RULES: Array<[RegExp, string | ((...m: string[]) => string)]> = [
  // «01:00 emas 13:00», «ertaga emas indinga» — rad etilgani o'qilmaydi.
  [
    u(
      `${L}(?:soat\\s*)?(?:\\d{1,2}(?:[:.]\\d{2})?|bugun|ertaga|indinga|${PART_WORD.slice(3, -1)})(?:\\s*(?:da|ga|larda))?\\s+emas${R}\\s*,?`,
    ),
    ' ',
  ],
  [u(`${L}не\\s+(?:в\\s*)?\\d{1,2}(?::\\d{2})?${R}\\s*,?(?:\\s*а${R})?`), ' '],
  // «Obed»
  [u(`${L}${NOON_WORD}\\s*(?:gacha|dan\\s+(?:oldin|avval))${R}`), 'tushgacha'],
  [u(`${L}${NOON_WORD}\\s*dan\\s*(?:keyin|so${AP}ng)${R}`), 'tushdan keyin'],
  [
    u(
      `${L}${NOON_WORD}\\p{L}*(?:\\s+(?:payt|vaqt|mahal)\\p{L}*)?${R}|${L}tush\\s+(?:payt|vaqt|mahal)\\p{L}*${R}|${L}(?:tushki(?:ga)?|tushga|kunduzi|kunduzgi|kunduz)${R}`,
    ),
    'tushda',
  ],
  [u(`${L}в\\s+обед${R}`), 'днём'],
  [u(`${L}в\\s+час\\s+дня${R}|${L}в\\s+час${R}(?!\\s*ноч)`), 'в 13:00'],
  [u(`${L}к\\s+(?=\\d{1,2}(?::\\d{2})?${R})`), 'в '],
  // «Soat birlarda», «soat bir yarimda», «soat 2 yarimda»
  [
    u(
      `${L}soat\\s+(${HOUR_WORD}|\\d{1,2})\\s*yarim(?:lar)?(?:da|ga)?(?![\\p{L}])`,
    ),
    (_m, h) => {
      const n = /\d/.test(h) ? Number(h) : hourOf(h);
      return n ? `soat ${n}:30` : _m;
    },
  ],
  [
    u(`${L}soat\\s+(${HOUR_WORD})\\s*(?=(?:lar)?(?:da|ga|dan|gacha)?${R})`),
    (_m, h) => {
      const n = hourOf(h);
      return n ? `soat ${n} ` : _m;
    },
  ],
  // «Bugun kech 7 da», «kech soat 8 larda» — kechqurun.
  [
    u(
      `${L}(?:kech|oqshom|shom)(?=\\s+(?:soat\\s*)?\\d{1,2}(?::\\d{2})?\\s*(?:da|larda|lar|ga)${R})`,
    ),
    'kechqurun',
  ],
  // «Tushda 1 da», «kechki 7 larda» — kun qismidan keyingi son ham soat.
  [
    u(`${L}(${PART_WORD})\\s+(\\d{1,2})(?=\\s*(?:da|larda|lar|ga)${R})`),
    '$1 soat $2',
  ],
  // «Vaqtini 13 ga o'zgartir» — narx yoki raqam emas, vaqt so'zi bor.
  [
    u(
      `${L}(vaqt\\p{L}*\\s+(?:\\p{L}+\\s+)?)(\\d{1,2})(?=\\s*(?:da|ga|larga|larda)${R})`,
    ),
    '$1soat $2',
  ],
];

export function plainTime(text: string): string {
  return RULES.reduce(
    (t, [re, to]) =>
      typeof to === 'string' ? t.replace(re, to) : t.replace(re, to),
    text,
  );
}

/**
 * «1:00», «2:30» — ish kunidagi 13:00, 14:30: tunda haydovchi bormaydi. Tun
 * yoki tong aytilsa — o'zi. Kechqurun aytilsa 6:30 → 18:30. `literalZero` —
 * eslatmada «05:30» aynan shunday yoziladi (24 soatlik), tegilmaydi.
 */
export function dayHour(
  raw: string,
  o: {
    morning: boolean;
    evening: boolean;
    night: boolean;
    literalZero?: boolean;
  },
): number {
  const h = Number(raw);
  if (o.night) return h >= 8 && h <= 11 ? h + 12 : h;
  if (o.morning) return h;
  if (h >= 1 && h <= 6 && !(o.literalZero && raw.startsWith('0')))
    return h + 12;
  return o.evening && h >= 7 && h < 12 ? h + 12 : h;
}
