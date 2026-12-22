import { toLatin } from '../../driver-tracking/geo-place-rules';
import { extractOrderRef } from '../tools/assistant-message.util';
import { foldText, matchesAny, parseAnyScript } from './action-text.util';
import { parseWhen } from './action-when';

/**
 * ANIQ so'rovni MODELSIZ o'qish: eslatma, izoh, xodimga xabar, qo'ng'iroq.
 * Ikki sabab: model yiqilsa (kvota 429) ham karta chiqadi, vaqt va matn esa
 * xodimning O'Z so'zidan — DeepSeek «soat 18:00 da» ni `minutes: 0` qilib
 * yozgan edi. Tushunarsiz bo'lsa `null` — model qaroriga qoladi. Sof.
 */
const REMIND = /eslat(?!ma)|eslatma qo.?y|yodimga sol|напомни|remind/;
const REMIND_WORDS =
  /(?:ni ham|ni)?\s*(?:eslatma qo.?y\p{L}*|eslat\p{L}*|yodimga sol\p{L}*|напомни\p{L}*(?:\s+мне)?|remind me(?: to)?)/giu;

export type ReminderRequest = {
  minutes?: number;
  time?: string;
  dayOffset?: number;
  /** Bo'sh — nimani eslatish aytilmagan. */
  note: string;
};

/** «30 daqiqadan keyin …», «25-dekabr soat 10 da …», «dushanba kuni … eslat». */
export function parseReminderRequest(
  message: string,
  now = new Date(),
): ReminderRequest | null {
  return parseAnyScript(
    message.trim(),
    (text) => {
      if (!REMIND.test(text.toLowerCase())) return null;
      const { when, rest } = parseWhen(text, now);
      if (!when) return null;
      const note = rest
        .replace(REMIND_WORDS, ' ')
        .replace(/(?<!\p{L})(?:menga|mening|мне)(?!\p{L})/giu, ' ')
        .replace(/[,.:;!?]+(?=\s|$)/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        // «hisobot topshirishni eslat» → «hisobot topshirish».
        .replace(/(ish|moq)ni$/, '$1');
      return { ...when, note: note.length >= 3 ? note : '' };
    },
    (r, back) => ({ ...r, note: back(r.note) }),
  );
}

/** «№ 12 izohiga yoz: …», «12-buyurtmaga izoh qo'sh: …». */
export function parseNoteRequest(
  message: string,
): { orderRef: string; note: string } | null {
  return parseAnyScript(
    message.trim(),
    (text) => {
      // Ekranda raqam «№ 12» — ilgari faqat «#12» o'qilardi va «№ 9 izohiga
      // yoz: …» «№ 9 izohi» ismli xodimga xabar deb rad etilardi.
      const m =
        /izoh(?:iga|ga)?\s*(?:(?:qo.?sh|yoz)\p{L}*\s*[:,—-]?|[:—-])\s*(.+)$/isu.exec(
          text,
        );
      const orderRef = m && extractOrderRef(text.slice(0, m.index));
      const note = m?.[1].trim() ?? '';
      return orderRef && note.length >= 2 ? { orderRef, note } : null;
    },
    (r, back) => ({ ...r, note: back(r.note) }),
  );
}

export type StaffMessageRequest = {
  name: string;
  text: string;
  /** Ikki nuqtasiz yozilgan — ism xodimga mos kelmasa bu xabar emas. */
  loose?: boolean;
};

/** «Umid Qodirovga xabar yubor: …», «Umidga ayt ertaga erta kelsin». */
export function parseStaffMessage(message: string): StaffMessageRequest | null {
  return parseAnyScript(
    message.trim(),
    (text) => {
      const m =
        /^([^\d#№:]{2,60}?)\s*(?:ga|ka|qa)\s+(?:xabar\s+(?:yubor|yoz)|ayt|yoz)(?:ib qo.?y|ing|gin)?(?!\p{L})\s*([:,—-]?)\s*(.+)$/isu.exec(
          text,
        );
      if (!m) return null;
      const name = m[1].trim();
      const body = m[3].trim();
      if (body.length < 2 || /izoh|^(men|biz)$/i.test(name)) return null;
      return { name, text: body, ...(m[2] ? {} : { loose: true }) };
    },
    (r, back) => ({ ...r, name: r.name, text: back(r.text) }),
  );
}

const CALL =
  /qongiroq\S*\s+(rejalashtir(?!il|gan)|qoy(?!il|gan)|belgila(?!n|gan))|rejalashtir(?!il|gan)\S*\s+qongiroq|запланируй\S*.{0,20}звон|schedule (a )?call/;

/** Qo'ng'iroq rejasi: vaqt (aytilgan bo'lsa); mijoz bazadan topiladi. */
export function parseCallRequest(
  message: string,
  now = new Date(),
): { time?: string; dayOffset?: number; rest: string } | null {
  if (!matchesAny(CALL, message)) return null;
  const latin = /[а-яё]/i.test(message) ? toLatin(message) : message;
  const own = parseWhen(message, now);
  const { when, rest } = own.when ? own : parseWhen(latin, now);
  // Kun aytilib soat aytilmasa — qo'ng'iroqning odatdagi soati (10:00).
  const said = /\d\s*:\s*\d|soat|(?<!\p{L})(в|at)\s*\d|ertalab|tush|kech/iu;
  return {
    ...(when?.time && said.test(latin) ? { time: when.time } : {}),
    ...(when?.dayOffset ? { dayOffset: when.dayOffset } : {}),
    rest,
  };
}

/** Bir gapda bir nechta ish yoki savol bo'lsa — model ajratadi. */
export function isSingleRequest(message: string): boolean {
  const text = message.trim();
  return (
    text.length <= 400 &&
    !/[\r\n]/.test(text) &&
    !text.endsWith('?') &&
    !/(?<![a-zа-яё])(va|hamda|keyin esa|и|and)(?![a-zа-яё])/.test(
      foldText(text.split(':')[0]),
    )
  );
}
