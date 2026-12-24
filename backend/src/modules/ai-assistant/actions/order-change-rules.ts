import { foldText } from './action-text.util';
import { readEither, parseWindow, type SpokenWindow } from './action-when';
import { ORDER_REF } from './schedule-rules';

/**
 * «№ 12 muddatini 28-dekabrga sur», «№ 12 ni tezkor qil», «№ 5 shikoyatini
 * yop: qayta yuvib berdik». Modelsiz: sana, tur va yechim xodimning o'z
 * so'zidan — model yechimni to'qisa, shikoyat noto'g'ri sabab bilan yopilardi.
 */
export type OrderChangeRequest =
  | {
      kind: 'deadline';
      window: SpokenWindow | null;
      past: boolean;
    }
  | { kind: 'type'; to: 'standard' | 'express' };

const has = (message: string, re: RegExp) =>
  re.test(foldText(message)) || re.test(message.toLowerCase());

/** «Eslatma», «izoh» ichidagi gap — matn; «qarz muddati» — buyurtmaniki emas. */
const NOT_THIS =
  /eslat|izoh|qarz|tolov|obuna|xabar (yubor|yoz)|напомн|долг|remind|debt/u;
const DEADLINE = /muddat|tayyor bolish (kun|sana|vaqt)|срок|deadline|due date/u;
const CHANGE =
  /kochir|(?<!\p{L})sur(ib|ing|gin)?(?!\p{L})|ozgartir|uzaytir|belgila|(?<!\p{L})(qoy|qil|otkaz)|перенес|измени|продли|поставь|move|change|extend|set/u;
/** «Tezkor qilingan» — xabar, «tezkor qil» — buyruq. */
const TO_EXPRESS =
  /tezkor(ga|ka)?\s+(qil(?!gan|in)|otkaz(?!il|gan)|aylantir(?!il|gan)|belgila(?!n|gan))|(сделай|переведи|поставь).{0,30}(экспресс|срочн\S* тариф)|make .{0,20}express/u;
const TO_STANDARD =
  /(standart|oddiy)(ga|ka)?\s+(qil(?!gan|in)|otkaz(?!il|gan)|aylantir(?!il|gan)|qaytar(?!il|gan)|belgila(?!n|gan))|tezkor(likni|ni|dan)\s+(olib tashla|bekor|chiqar)|(сделай|переведи|верни).{0,30}(стандарт|обычн)|make .{0,20}standard/u;

export function parseOrderChange(
  message: string,
  now = new Date(),
): OrderChangeRequest | null {
  if (has(message, NOT_THIS)) return null;
  if (has(message, TO_STANDARD)) return { kind: 'type', to: 'standard' };
  if (has(message, TO_EXPRESS)) return { kind: 'type', to: 'express' };
  if (!has(message, DEADLINE) || !has(message, CHANGE)) return null;
  const r = readEither(message, (text) =>
    parseWindow(
      text
        .replace(ORDER_REF, ' ')
        .replace(
          /(?<![\d:.])(?:soat\s*)?(\d{1,2}(?::\d{2})?)\s*(?:ga|gacha)(?!\p{L})/gu,
          'soat $1 da',
        ),
      now,
    ),
  );
  return { kind: 'deadline', window: r.window, past: r.past };
}

export type ComplaintSolution = 'rewash' | 'discount' | 'apology' | 'unfounded';

export type ComplaintCloseRequest = {
  /** `null` — qanday hal bo'lgani aytilmagan. */
  resolution: ComplaintSolution | null;
  /** Xodimning o'z so'zi (ikki nuqtadan keyin). */
  note: string | null;
};

const COMPLAINT = /shikoyat|etiroz|жалоб|complaint/u;
const CLOSE =
  /(?<!\p{L})yop(?!il|gan)|hal (qil(?!in|gan)|et|bol)|закро|решен|(?<!\p{L})(close|resolve)/u;
/** Tartib muhim: «asossiz» boshqa so'zlar bilan birga kelsa ham asossiz. */
const SOLUTIONS: Array<[RegExp, ComplaintSolution]> = [
  [
    /asossiz|notogri shikoyat|tasdiqlanmadi|необоснован|unfounded/u,
    'unfounded',
  ],
  [/qayta yuv|перестир|повторн\S* (стир|чист)|rewash/u, 'rewash'],
  [/chegirma|kechib|kechdik|скидк|discount/u, 'discount'],
  [/uzr|kechirim|tushuntir|rozi bol|gaplash|извин|объяснил|apolog/u, 'apology'],
];

export function parseComplaintClose(
  message: string,
): ComplaintCloseRequest | null {
  if (!has(message, COMPLAINT) || !has(message, CLOSE)) return null;
  if (has(message, /eslat|izoh|напомн|remind/u)) return null;
  // «10:30» dagi ikki nuqta izoh boshlanishi emas.
  const at = /:(?!\d)/.exec(message);
  const note = at
    ? message
        .slice(at.index + 1)
        .trim()
        .slice(0, 300)
    : '';
  return {
    resolution: SOLUTIONS.find(([re]) => has(message, re))?.[1] ?? null,
    note: note || null,
  };
}
