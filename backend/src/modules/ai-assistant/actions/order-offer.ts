import { askLang, type AskLang } from './direct-command';
import {
  extractUzPhone,
  foldText,
  isQuestionLike,
  matchesAny,
} from './action-text.util';

/**
 * Yolg'on «yo'q»: xodim buyurtma ochishni so'radi, gapi tanilmadi va model
 * «men o'zim buyurtma ocholmayman, menda bunday amal yo'q» dedi (egasining
 * ovozli suhbati, 2026-12-27). Promptdagi taqiq kafolat emas — javob shu
 * yerda tekshiriladi. Faqat shu amalga huquqi BOR xodim uchun chaqiriladi:
 * huquqi yo'qqa «ocholmayman» — rost.
 */
const ORDER = '(?:buyurtma|zakaz)';
const OPEN = '(?:och|yarat|rasmiylashtir|yoz|kirit|qosh)';
const DENIES_UZ = new RegExp(
  [
    `${ORDER}[^.!?\\n]*?(?<![a-z])${OPEN}(?:ib)?(?:\\s+ber)?(?:a)?\\s?olmay(?:man|miz)`,
    `${ORDER}[^.!?\\n]*?(?:menda|mening)[^.!?\\n]*?(?:amal|imkon\\S*|huquq\\S*|vosita\\S*)\\s+yoq`,
    `(?:menda|mening)[^.!?\\n]*?${ORDER}[^.!?\\n]*?(?:amal|imkon\\S*|huquq\\S*|vosita\\S*)\\s+yoq`,
  ].join('|'),
);
const DENIES_RU_EN =
  /не\s+(?:могу|умею)[^.!?\n]*(?:созда|откры|оформ|добав)[^.!?\n]*заказ|заказ[^.!?\n]*(?:созда|откры|оформ)[^.!?\n]*не\s+(?:могу|умею)|(?:can(?:no|['’])t|unable to|not able to)[^.!?\n]*(?:create|open|place|add)[^.!?\n]*order/;
/** Mavjud buyurtma haqida («yopilganini qayta ocholmayman») — rost bo'lishi mumkin. */
const EXISTING =
  /№|qayta|yopilgan|yakunlangan|bekor qilingan|закрыт|заново|повторно|reopen|closed/;

const denies = (sentence: string): boolean =>
  !matchesAny(EXISTING, sentence) &&
  (DENIES_UZ.test(foldText(sentence)) ||
    DENIES_RU_EN.test(sentence.toLowerCase()));

const sentencesOf = (line: string): string[] => line.split(/(?<=[.!?])\s+/);

export const deniesNewOrder = (answer: string): boolean =>
  answer.split('\n').some((l) => sentencesOf(l).some(denies));

const CAN: Record<AskLang, string> = {
  uz: 'Yangi buyurtmani shu yerda ocha olamiz: «yangi buyurtma och» deb yozing, mijozning telefoni va manzilini ayting.',
  cyrl: 'Янги буюртмани шу ерда оча оламиз: «янги буюртма оч» деб ёзинг, мижознинг телефони ва манзилини айтинг.',
  ru: 'Новый заказ можно открыть прямо здесь: напишите «открой новый заказ», телефон и адрес клиента.',
  en: 'A new order can be opened right here: type “create a new order” with the customer’s phone and address.',
};

/** Savolga javobda: yolg'on gap olib tashlanadi, o'rniga to'g'risi aytiladi. */
export function withoutFalseDenial(answer: string, locale: string): string {
  if (!deniesNewOrder(answer)) return answer;
  const rest = answer
    .split('\n')
    .map((line) => {
      const head = /^\s*(?:[-*•]|\d+[.)])\s+/.exec(line)?.[0] ?? '';
      const kept = sentencesOf(line.slice(head.length))
        .filter((s) => !denies(s))
        .join(' ');
      return kept.trim() ? head + kept : line.trim() ? null : line;
    })
    .filter((l): l is string => l !== null)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return [CAN[askLang(locale)], rest].filter(Boolean).join('\n\n');
}

/** Rad etilgan gap buyurtma SO'ROVIMI (savol emas) — «ochaymi?» deb so'raladi. */
export const asksForOrder = (message: string): boolean =>
  !isQuestionLike(message) &&
  !/№|#\d/.test(message) &&
  (matchesAny(/buyurtma|buyrutma|zakaz|заказ|(?<![a-z])order/, message) ||
    extractUzPhone(message) !== null);
