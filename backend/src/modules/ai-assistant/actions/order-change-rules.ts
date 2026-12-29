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
      /** «3 kunga uzaytir» — hozirgi muddatga qo'shiladi. */
      addDays?: number;
      window: SpokenWindow | null;
      past: boolean;
    }
  | { kind: 'type'; to: 'standard' | 'express' };

const has = (message: string, re: RegExp) =>
  re.test(foldText(message)) || re.test(message.toLowerCase());

/** «Eslatma», «izoh» ichidagi gap — matn; «qarz muddati» — buyurtmaniki emas. */
const NOT_THIS =
  /eslat|izoh|qarz|tolov|obuna|xabar (yubor|yoz)|напомн|долг|remind|debt/u;
const DEADLINE =
  /muddat|(?<!\p{L})srok|tayyor bolish (kun|sana|vaqt)|срок|deadline|due date/u;
const CHANGE =
  /kochir|(?<!\p{L})sur(ib|ing|gin)?(?!\p{L})|ozgartir|uzaytir|belgila|(?<!\p{L})(qoy|qil|otkaz)|перенес|измени|продли|поставь|move|change|extend|set/u;
/** «Tezkor qilingan» — xabar, «tezkor qil» — buyruq. */
const TO_EXPRESS =
  /(tezkor|ekspress|express)(ga|ka)?\s+(bolsin|ozgartir(?!il|gan)|qil(?!gan|in)|otkaz(?!il|gan)|aylantir(?!il|gan)|belgila(?!n|gan))|(сделай|переведи|поставь).{0,30}(экспресс|срочн\S* тариф)|make .{0,20}express/u;
/**
 * Jonli gap: «tezkor xizmat ko'rsatiladigan qilib belgilang», «tezkor xizmat
 * ko'rsatishimiz kerak ekan». Oradagi so'zlar ro'yxat bilan cheklangan:
 * «tezkor narxini o'zgartir» — tur emas.
 */
const TO_EXPRESS_SPOKEN =
  /(?<![a-z])(tezkor|ekspress|express)(ga|ka|roq)?(\s+(xizmat|korsat|buyurtma|zakaz|tur|rejim|tarif|holat|yuvish|qilib|qilish|deb)[a-z]*){1,4}\s+(belgila(?!n|gan)|qil(?!gan|in|ma)|otkaz(?!il|gan|ma)|ozgartir(?!il|gan|ma)|aylantir(?!il|gan|ma)|qoy(?!il|gan|ma)|bolsin|kerak(?!mas|\s*emas))|(?<![a-z])(tezkor|ekspress|express)\s+xizmat\s+korsat(ing|aylik|ilsin|gin)?(?![a-z])/;
const TO_STANDARD =
  /(standart|oddiy)(ga|ka)?\s+(bolsin|ozgartir(?!il|gan)|qil(?!gan|in)|otkaz(?!il|gan)|aylantir(?!il|gan)|qaytar(?!il|gan)|belgila(?!n|gan))|tezkor(likni|ni|dan)\s+(olib tashla|bekor|chiqar)|(сделай|переведи|верни).{0,30}(стандарт|обычн)|make .{0,20}standard/u;

export function parseOrderChange(
  message: string,
  now = new Date(),
): OrderChangeRequest | null {
  if (has(message, NOT_THIS)) return null;
  if (has(message, TO_STANDARD)) return { kind: 'type', to: 'standard' };
  if (has(message, TO_EXPRESS) || has(message, TO_EXPRESS_SPOKEN))
    return { kind: 'type', to: 'express' };
  if (!has(message, DEADLINE) || !has(message, CHANGE)) return null;
  const more =
    /(?<![\p{L}\d])(\d{1,2}|bir|ikki|uch|tort|besh|yetti|on)\s*kun(ga)?\s+(uzaytir|sur|kechiktir|kochir|qosh)/u.exec(
      foldText(message),
    ) ??
    // «Muddatini uzaytir ikki kunga» — og'zaki tartib.
    /(?:uzaytir|kechiktir)\S*\s+(?:yana\s+)?(\d{1,2}|bir|ikki|uch|tort|besh|yetti|on)\s*kun(?!i)/u.exec(
      foldText(message),
    );
  if (more) {
    const days =
      Number(more[1]) ||
      { bir: 1, ikki: 2, uch: 3, tort: 4, besh: 5, yetti: 7, on: 10 }[more[1]]!;
    return { kind: 'deadline', addDays: days, window: null, past: false };
  }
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
