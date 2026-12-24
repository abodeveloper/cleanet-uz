import { foldText } from './action-text.util';

/**
 * Ism BAZADAGI yozuvda. Rus tilida ishlaydigan xodim «Камола Назарова»,
 * «заказ Сардора», «Умид Кодиров» deb yozadi, bazada esa «Kamola Nazarova»,
 * «Sardor», «Umid Qodirov» — qidiruv hech kimni topmasdi (rus tilidagi rol
 * sinovi, 2026-12-25). Aniq moslik ustun; bo'shroq solishtirish faqat u
 * topilmaganda. Sof.
 */
const looseName = (word: string): string =>
  foldText(word)
    .replace(/q/g, 'k')
    .replace(/x/g, 'h')
    .replace(/u/g, 'o')
    .replace(/(?<=[aeio])y(?=e)/g, '')
    .replace(/[^a-z]/g, '');

const CYRILLIC = /[а-яё]/i;

/** Ruscha kelishik: «Сардора», «Умиду», «Камолы» → «sardor», «umid», «kamola». */
export function nameForms(word: string): string[] {
  const base = looseName(word);
  if (!CYRILLIC.test(word) || base.length < 4) return base ? [base] : [];
  const stem = base.replace(/(?:oy|om|em|[yaoei])$/, '');
  return stem !== base && stem.length >= 3 ? [base, stem, `${stem}a`] : [base];
}

const wordsOf = (name: string): string[] =>
  name.split(/[\s-]+/).filter(Boolean);

/** So'z shu ismning bo'lagimi — bo'sh solishtirish bilan. */
export function isNamePart(word: string, fullName: string): boolean {
  const parts = new Set(wordsOf(fullName).map(looseName));
  return nameForms(word).some((f) => parts.has(f));
}

/** Qidiruvdagi har ism bo'lagi bazadagi yozuvga almashadi; topilmasa — o'zi. */
export function fixSpelling(search: string, names: string[]): string {
  const exact = new Map<string, string>();
  const loose = new Map<string, string>();
  for (const w of names.flatMap(wordsOf)) {
    const f = foldText(w);
    if (!exact.has(f)) exact.set(f, w);
    const l = looseName(w);
    if (l.length >= 3 && !loose.has(l)) loose.set(l, w);
  }
  return search
    .split(/(\s+)/)
    .map((w) => {
      if (!/\p{L}{3}/u.test(w)) return w;
      return (
        exact.get(foldText(w)) ??
        nameForms(w)
          .map((f) => loose.get(f))
          .find((x) => x !== undefined) ??
        w
      );
    })
    .join('');
}
