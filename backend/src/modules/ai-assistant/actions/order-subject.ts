import type { GeminiTurn } from '../gemini.client';
import { extractOrderRef } from '../tools/assistant-message.util';
import {
  extractUzPhone,
  foldText,
  isQuestionLike,
  matchesAny,
} from './action-text.util';
import { nameTokens, type NameToken } from './order-action-rules';
import { parseOrderChange } from './order-change-rules';

/**
 * Raqamsiz buyruq qaysi buyurtma haqida. Ovozli suhbatda hech kim «№ 15»
 * demaydi: buyurtma ochilgach «uni tezkorga o'tkaz» deyiladi (egasi,
 * 2026-12-25). Natija doim tasdiq kartasi — raqami va mijozi ko'rinib turadi.
 */
const TALK_TURNS = 8;

/** Oxirgi tilga olingan buyurtma; o'sha xabarda bir nechta bo'lsa — `null`. */
export function talkedOrder(dialog: GeminiTurn[]): string | null {
  for (const turn of dialog.slice(-TALK_TURNS).reverse()) {
    const refs = new Set(
      [...turn.text.matchAll(/№\s*(\d{1,8})/g)].map((m) => m[1]),
    );
    if (refs.size) return refs.size === 1 ? [...refs][0] : null;
  }
  return null;
}

const isPerson = (t: NameToken) => t.surname || (t.capital && t.index > 0);

/** Gapda kimdir ismi bilan aytilgan — unda suhbatdagi buyurtma olinmaydi. */
export const namesSomeone = (message: string): boolean =>
  nameTokens(message).some(isPerson) ||
  /(?<![a-z])(?!uning|shuning|buning|oshaning|mijozning|odamning)[a-z]{3,}ning\s+(buyurtma|zakaz)/.test(
    foldText(message),
  );

/** «Tezkorga o'tkaz» — tur buyrug'i. «Oddiy qilib tushuntir» — emas. */
export function isTypeChange(message: string): boolean {
  const change = parseOrderChange(message);
  return (
    change?.kind === 'type' &&
    !isQuestionLike(message) &&
    (change.to === 'express' ||
      matchesAny(
        /buyurtma|zakaz|tezkor|(?<![a-z])(oddiy|standart)ga(?![a-z])|(?<![a-z])turi?(ga|ni)|заказ/,
        message,
      ))
  );
}

export const lacksOrder = (message: string): boolean =>
  extractOrderRef(message) === null;

/**
 * «Akrom Komilovga buyurtma och» — telefoni bir-ikki gap oldin aytilgan bo'lsa
 * qayta so'ralmaydi. Faqat O'SHA ism bilan bir xabarda kelgan raqam olinadi.
 */
export function phoneSaidWith(
  message: string,
  dialog: GeminiTurn[],
): string | null {
  if (extractUzPhone(message)) return null;
  const who = nameTokens(message)
    .filter(isPerson)
    .flatMap((t) => t.variants);
  if (!who.length) return null;
  for (const turn of dialog.slice(-TALK_TURNS).reverse()) {
    if (turn.role !== 'user') continue;
    const phone = extractUzPhone(turn.text);
    if (!phone) continue;
    const said = nameTokens(turn.text).flatMap((t) => t.variants);
    if (who.some((w) => said.includes(w))) return phone;
  }
  return null;
}

/** Ikki buyruq bitta odam haqida: telefoni yoki ismi bir xil, ziddiyati yo'q. */
export function samePersonSaid(a: string, b: string): boolean {
  const [pa, pb] = [extractUzPhone(a), extractUzPhone(b)];
  if (pa && pb) return pa === pb;
  const people = (t: string) => nameTokens(t).filter(isPerson);
  const said = nameTokens(b).flatMap((t) => t.variants);
  const mine = people(a);
  const surnames = mine.filter((t) => t.surname);
  const other = people(b).filter((t) => t.surname);
  // «Sardor Rahimov» va «Sardor Karimov» — boshqa odamlar.
  if (
    surnames.length &&
    other.length &&
    !surnames.some((t) => t.variants.some((v) => said.includes(v)))
  ) {
    return false;
  }
  return mine.some((t) => t.variants.some((v) => said.includes(v)));
}
