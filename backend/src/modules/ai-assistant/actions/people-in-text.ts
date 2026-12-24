import { foldText } from './action-text.util';
import { NAME_SUFFIX } from './lead-outcome-rules';

export type Person = { id: string; name: string };

export const wordsOf = (text: string) => foldText(text).split(/[^\p{L}\d]+/u);

/** Ismning nechta so'zi gapda bor (qo'shimchasi bilan: «Bekzodning»). */
export const nameHits = (said: string[], name: string | null) =>
  wordsOf(name ?? '')
    .filter((w) => w.length >= 3)
    .filter((w) =>
      said.some((s) => s.startsWith(w) && NAME_SUFFIX.test(s.slice(w.length))),
    ).length;

/** Gapda aytilgan xodimlar — eng ko'p so'zi mos kelganlar; hech kim — bo'sh. */
export function peopleIn<T extends Person>(said: string[], people: T[]): T[] {
  const scored = people
    .map((p) => ({ p, n: nameHits(said, p.name) }))
    .filter((x) => x.n > 0);
  const top = Math.max(0, ...scored.map((x) => x.n));
  return scored.filter((x) => x.n === top).map((x) => x.p);
}

/** Hech bir xodimga to'g'ri kelmaydigan familiya («… Rahimovni»). */
export const strangeSurname = (said: string[], people: Person[]): boolean =>
  said.some(
    (w) =>
      /(ov|ev|yev|ova|eva|yeva)(ga|ni|ning|dan)?$/.test(w) &&
      !people.some((p) => nameHits([w], p.name) > 0),
  );
