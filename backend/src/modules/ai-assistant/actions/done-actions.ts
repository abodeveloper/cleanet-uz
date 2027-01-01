import { toCyrillic } from '../../../common/utils/uz-cyrillic.util';
import {
  ASSIGN_DRIVER_INTENT,
  describeResultUz,
  tashkentWhen,
  type AssistantActionResult,
} from './assistant-actions';
import type { DoneAction } from './assistant-action-use.service';
import {
  foldText,
  isQuestionLike,
  matchesAny,
  extractUzPhone,
} from './action-text.util';
import { isCustomerMessage } from './customer-message-rules';
import { parseReminderRequest, parseStaffMessage } from './explicit-actions';
import { parseOrderChange } from './order-change-rules';
import { lacksOrder, namesSomeone } from './order-subject';
import { parseReschedule } from './schedule-rules';
import { asksActionResult, type CardResult } from './card-result';

/**
 * Karta bosilgandan KEYIN: AI nima bajarilganini aniq biladi va «rostdan
 * bosdimmi?» ga modelsiz javob beradi. Ilgari u suhbatni qayta o'qib yoki
 * bazadan izlab, «hozir ko'raman» derdi va ba'zan «bajarilmagan» deb
 * adashardi (egasi, 2026-12-30). Sof.
 */

/** Yaratilgan narsa — keyin o'chirilsa mazmuni ham yangilanadi (`undone`). */
export function resultRef(r: AssistantActionResult): string | null {
  if ('alertId' in r && r.alertId) return r.alertId;
  return 'orderId' in r ? r.orderId : null;
}

const quote = (v: unknown): string =>
  typeof v === 'string' && v.trim()
    ? `: «${v.replace(/\s+/g, ' ').trim().slice(0, 160)}»`
    : '';

/** Natija + nima ekani: «Eslatma qo'yildi — ertaga 09:00: «soliq»». */
export function doneSummaryUz(
  r: AssistantActionResult,
  params: unknown,
): string {
  const p = (params ?? {}) as Record<string, unknown>;
  const base = describeResultUz(r);
  switch (r.type) {
    case 'add_order_note':
    case 'open_complaint':
    case 'record_expense':
      return `${base}${quote(p.note)}`;
    case 'remind_me':
      return r.report ? base : `${base}${quote(p.text)}`;
    case 'message_staff':
    case 'message_customer':
    case 'message_group':
    case 'tell_office':
      return `${base}${quote(p.text)}`;
    case 'cancel_order':
      return `${base}${quote(p.reason)}`;
    case 'schedule_call': {
      const names = Array.isArray(p.customers)
        ? (p.customers as Array<{ name?: string }>)
            .slice(0, 5)
            .map((c) => c.name)
            .filter(Boolean)
            .join(', ')
        : '';
      return r.scheduled && typeof p.scheduledAt === 'string'
        ? `${base}: ${names}, ${tashkentWhen(p.scheduledAt)}`
        : base;
    }
    default:
      return base;
  }
}

/** Prompt bloki: model buni qayta tekshirmaydi. */
export function doneBlock(done: DoneAction[]): string {
  if (!done.length) return '';
  return `## Shu xodim o‘zi tasdiqlab BAJARGAN oxirgi ishlar (bazadan, aniq, yangisi birinchi)
${done.map((d) => `- ${tashkentWhen(d.at.toISOString())}: ${d.text}`).join('\n')}

`;
}

type Lang = 'uz' | 'cyrl' | 'ru' | 'en';
type Key = 'done' | 'pending' | 'cancelled' | 'failed' | 'earlier';
const SAY: Record<Key, Record<Exclude<Lang, 'cyrl'>, (t: string) => string>> = {
  done: {
    uz: (t) => `Ha, tasdiqladingiz va bajarildi. ${t}`.trim(),
    ru: (t) => `Да, вы подтвердили, и всё выполнено. ${t}`.trim(),
    en: (t) => `Yes, you confirmed it and it is done. ${t}`.trim(),
  },
  pending: {
    uz: () =>
      'Hali yo‘q: karta tasdiqlanmagan, shuning uchun hech narsa yozilmadi. Yuqoridagi kartada «Bajarish» ni bossangiz, darhol bajariladi.',
    ru: () =>
      'Ещё нет: карточка не подтверждена, поэтому ничего не записано. Нажмите «Выполнить» в карточке выше, и всё будет сделано.',
    en: () =>
      'Not yet: the card is not confirmed, so nothing was recorded. Press “Do it” on the card above and it is done at once.',
  },
  cancelled: {
    uz: () => 'Yo‘q, uni bekor qildingiz. Hech narsa yozilmadi.',
    ru: () => 'Нет, вы это отменили. Ничего не записано.',
    en: () => 'No, you cancelled it. Nothing was recorded.',
  },
  failed: {
    uz: (t) =>
      `Yo‘q, bajarilmadi${t ? `: ${t.replace(/[.\s]+$/, '')}` : ''}. Hech narsa yozilmadi.`,
    ru: (t) =>
      `Нет, не выполнено${t ? `: ${t.replace(/[.\s]+$/, '')}` : ''}. Ничего не записано.`,
    en: (t) =>
      `No, it failed${t ? `: ${t.replace(/[.\s]+$/, '')}` : ''}. Nothing was recorded.`,
  },
  earlier: {
    uz: (t) => `Oxirgi bajargan ishingiz: ${t}`,
    ru: (t) => `Ваше последнее выполненное действие: ${t}`,
    en: (t) => `Your last completed action: ${t}`,
  },
};

const say = (key: Key, text: string, lang: Lang): string =>
  lang === 'cyrl' ? toCyrillic(SAY[key].uz(text)) : SAY[key][lang](text);

type Turn = { role: string; cards?: CardResult[] };
/** Karta shuncha oxirgi xabar ichida bo'lsa «u» — o'sha. */
const NEAR_TURNS = 6;

/**
 * «Bosdimmi?», «bajarildimi?», «tasdiqladim» — javob kartaning o'zidan.
 * Boshqa buyurtma raqami aytilgan bo'lsa — `null`: u holat savoli.
 */
export function actionResultAnswer(
  message: string,
  history: Turn[] | undefined,
  done: DoneAction[],
  lang: Lang,
): string | null {
  if (!asksActionResult(message)) return null;
  const asked = /№\s*(\d+)/.exec(message)?.[1];
  const about = (text: string) =>
    !asked || new RegExp(`№\\s*${asked}(?!\\d)`).test(text);
  const cards = [...(history ?? [])]
    .slice(-NEAR_TURNS)
    .reverse()
    .find((t) => t.role === 'assistant' && t.cards?.length)?.cards;
  if (cards) {
    const texts = (s: CardResult['state']) =>
      cards
        .filter((c) => c.state === s)
        .map((c) => c.text?.trim() ?? '')
        .filter(Boolean);
    // Bir nechta karta: qaysi bosilgani va qaysi kutayotgani ALOHIDA aytiladi.
    const parts = (['done', 'failed', 'pending', 'cancelled'] as const)
      .filter((s) => cards.some((c) => c.state === s))
      .map((s) => say(s, texts(s).join('. '), lang));
    if (about(cards.map((c) => c.text ?? '').join(' '))) {
      return parts.join('\n');
    }
    return null;
  }
  const kind = [
    [/buyurtma|zakaz|заказ|(?<![a-z])order/, /№/],
    [/eslatma|напомин|reminder/, /eslatma/i],
    [/chiqim|xarajat|расход|expense/, /chiqim/i],
    [/xabar|сообщен|message/, /xabar|yuborildi/i],
  ].find(([re]) => matchesAny(re, message))?.[1];
  const last = done.find((d) => about(d.text) && (!kind || kind.test(d.text)));
  return last
    ? say(
        'earlier',
        `${last.text} (${tashkentWhen(last.at.toISOString())})`,
        lang,
      )
    : null;
}

/** Vaqtdan tashqari so'zlar: «yo'q, vaqtini soat 10 ga o'zgartir» → «soat 10». */
const AROUND_TIME =
  /(?<![a-z])(yoq|yok|uni|shuni|buni|vaqti(?:ni)?|eslatma\S*|ozgartir\S*|kochir\S*|sur|qil|qoy|bolsin|kerak|iltimos|mayli|ga|нет|на|перенеси|лучше)(?![a-z])/g;

const DAY =
  /(?<![\p{L}\d])(ertaga|indinga?|bugun|\d{1,2}-(?:yanvar|fevral|mart|aprel|may|iyun|iyul|avgust|sentabr|oktabr|noyabr|dekabr))(?!\p{L})/iu;
const tashkentDay = (d: Date) =>
  new Date(d.getTime() + 5 * 3_600_000).toISOString().slice(0, 10);

/**
 * «Ertaga 16:00» dan keyin «yo'q, soat 17 da» — KUN o'sha qoladi (jonli
 * sinov, 2026-12-30: buyurtma bugunga ko'chib qolardi). `null` — «ertaga»
 * kecha aytilgan: taxmin qilinmaydi.
 */
function withDay(time: string, last: DoneAction, now: Date): string | null {
  if (
    DAY.test(time) ||
    /shanba|juma|kunga|soatga|daqiqaga|minutga/.test(time) ||
    !/\d/.test(time)
  ) {
    return time;
  }
  // Kutayotgan karta matni: «bugun 17:00 → ertaga 16:00» — yangisi olinadi.
  const day = DAY.exec(last.text.split('→').at(-1)!)?.[1].toLowerCase();
  if (!day) return time;
  if (/^\d/.test(day)) return `${day} ${time}`;
  if (tashkentDay(last.at) !== tashkentDay(now)) return null;
  return day === 'bugun' ? time : `${day} ${time}`;
}

const TIMED = new Set(['reschedule_order', 'create_order_draft']);

/** Tuzatilayotgan ish: oxirgi javobdagi YAGONA karta — bosilgan yoki kutayotgan. */
export function cardInTalk(
  last: Turn | undefined,
  done: DoneAction[],
  now = new Date(),
): DoneAction | undefined {
  const card =
    last?.role === 'assistant' && last.cards?.length === 1
      ? last.cards[0]
      : undefined;
  if (card?.state === 'done') return done[0];
  // Yangi buyurtma va eslatma kartasining o'z tuzatish yo'li bor.
  return card?.state === 'pending' &&
    card.text &&
    card.type &&
    !['create_order_draft', 'remind_me'].includes(card.type)
    ? { id: '', type: card.type, text: card.text, at: now }
    : undefined;
}

/**
 * Karta hozirgina bosildi va xodim uni TUZATYAPTI: «yo'q, soat 16 da»,
 * «haydovchini Rustamga almashtir», «tezkor qil». Raqam aytilmaydi — u o'sha
 * ish. Aniq bo'lmasa `null`: model suhbatdan va «bajarilgan ishlar» dan
 * tushunadi. Natija baribir tasdiq kartasi, raqami ko'rinib turadi.
 */
export function correctionOf(
  message: string,
  last: DoneAction | undefined,
  now = new Date(),
): string | null {
  if (
    !last ||
    !lacksOrder(message) ||
    extractUzPhone(message) ||
    isQuestionLike(message) ||
    message.trim().split(/\s+/).length > 12 ||
    parseStaffMessage(message) ||
    isCustomerMessage(message) ||
    /(?<![a-z])(yangi|yana|boshqa|bekor)(?![a-z])/.test(foldText(message))
  ) {
    return null;
  }
  const bare = foldText(message)
    .replace(AROUND_TIME, ' ')
    .replace(/[\s,.!]+/g, ' ')
    .trim();
  const time = withDay(bare, last, now);
  const onlyTime =
    time !== null &&
    /\d|ertaga|indin|bugun|tush|ertalab|kech/.test(time) &&
    time.split(/\s+/).length <= 5;
  if (last.type === 'remind_me') {
    const text = /«([^»]+)»/.exec(last.text)?.[1];
    return onlyTime &&
      text &&
      !/\d/.test(text) &&
      !parseReminderRequest(message)
      ? `${text} eslatmasini ${time} ga sur`
      : null;
  }
  const refs = new Set([...last.text.matchAll(/№\s*(\d+)/g)].map((m) => m[1]));
  if (refs.size !== 1 || last.type === 'cancel_order') return null;
  if (parseReminderRequest(message)) return null;
  const about = `№ ${[...refs][0]}`;
  // «Haydovchini Rustamga almashtir», «yo'q, Rustamga ber».
  const other =
    /(?:haydovchi|yuvuvchi)\S*\s+([\p{L}‘'`’ʻ]{3,})(?:ga|ka)\s+(?:almashtir|ozgartir|ber|qil)/iu.exec(
      foldText(message),
    ) ??
    (last.type === 'assign_driver'
      ? /^(?:yoq[\s,]+)?([\p{L}]{3,})(?:ga|ka)(?:\s+(?:ber|almashtir|biriktir|qil|bolsin))?[\s.!]*$/iu.exec(
          foldText(message),
        )
      : null);
  if (other) return `${about} ga ${other[1]}ni biriktir`;
  const full = `${about} ga ${message.trim()}`;
  if (matchesAny(ASSIGN_DRIVER_INTENT, full)) return full;
  if (namesSomeone(message)) return null;
  const direct = `${about} ni ${message.trim()}`;
  if (parseOrderChange(direct)) return direct;
  const move = parseReschedule(direct, now)?.window ? direct : null;
  // Faqat vaqt aytilgan: kun oldingi kartadan olinadi.
  if (onlyTime && (move || TIMED.has(last.type))) {
    const kept = `${about} vaqtini ${time} ga ko‘chir`;
    if (parseReschedule(kept, now)?.window) return kept;
  }
  return time === null ? null : move;
}
