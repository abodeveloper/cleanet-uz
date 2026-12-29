import { toLatin } from '../../driver-tracking/geo-place-rules';
import { extractOrderRef } from '../tools/assistant-message.util';
import { foldText, matchesAny, parseAnyScript } from './action-text.util';
import { parseWhen } from './action-when';
import {
  daysToMonthDay,
  parseRepeat,
  type ReminderRepeat,
} from './reminder-rules';

/**
 * ANIQ so'rovni MODELSIZ o'qish: eslatma, izoh, xodimga xabar, qo'ng'iroq.
 * Ikki sabab: model yiqilsa (kvota 429) ham karta chiqadi, vaqt va matn esa
 * xodimning O'Z so'zidan — DeepSeek «soat 18:00 da» ni `minutes: 0` qilib
 * yozgan edi. Tushunarsiz bo'lsa `null` — model qaroriga qoladi. Sof.
 */
const REMIND = /eslat(?!ma)|eslatma qo.?y|(yodimga|esimga) sol|напомни|remind/;
const REMIND_WORDS =
  /(?:ni ham|ni)?\s*(?:eslatma qo.?y\p{L}*|eslat\p{L}*|(?:yodimga|esimga) sol\p{L}*|напомни\p{L}*(?:\s+мне)?|remind me(?: to)?)/giu;

export type ReminderRequest = {
  minutes?: number;
  time?: string;
  dayOffset?: number;
  /** Bo'sh — nimani eslatish aytilmagan. */
  note: string;
  repeat?: ReminderRepeat;
  repeatDay?: number;
  /** «Har 2 soatda» — bunday takror yo'q, sababi aytiladi. */
  unsupportedRepeat?: boolean;
  /**
   * «Umidga ertaga 9 da eslat: hisobot topshirsin». FAQAT ism «eslat» ga
   * tutash kelganda: «Sardorga qo'ng'iroq qilishni eslat» — o'ziga eslatma.
   */
  person?: { name: string; note: string; strict: boolean };
};

/**
 * «Yo'q, 10 da eslat» — hozirgina chiqqan eslatma kartasining VAQTI tuzatildi.
 * Matni va kuni oldingi gapdan. Ilgari AI «qaysi vaqt?» deb qayta so'rardi.
 */
export function movedReminder(
  message: string,
  history: Array<{ role: string; text: string }>,
  now = new Date(),
): ReminderRequest | null {
  const before = history[history.length - 2];
  if (!before || before.role !== 'user' || message.split(/\s+/).length > 7) {
    return null;
  }
  const own = parseReminderRequest(message, now);
  if (own?.note || own?.repeat || own?.unsupportedRepeat) return null;
  const prev = parseReminderRequest(before.text, now);
  if (!prev?.note || prev.person) return null;
  const said = message.replace(
    /(?<![\d:])(\d{1,2})(?=\s*(?:da|larda|ga)(?!\p{L}))/u,
    (h, _n, at: number, all: string) =>
      /soat\s*$/i.test(all.slice(0, at)) ? h : `soat ${h}`,
  );
  const { when } = parseWhen(said, now);
  if (!when) return null;
  const named =
    /ertaga|bugun|indin|shanba|juma|\d\s*-?\s*(yan|fev|mar|apr|may|iyu|avg|sen|okt|noy|dek)/i;
  return {
    ...prev,
    ...(when.minutes != null
      ? { minutes: when.minutes, time: undefined, dayOffset: undefined }
      : {
          minutes: undefined,
          time: when.time,
          dayOffset: named.test(message) ? when.dayOffset : prev.dayOffset,
        }),
  };
}

const PERSON =
  /^\s*([^\d#№:]{2,40}?)\s*(?:ga|ka|qa)\s+(?:eslatma qo.?y\p{L}*|eslat\p{L}*(?:\s+qo.?y\p{L}*)?)\s*([:,—-]?)\s*(.+)$/isu;

/** «30 daqiqadan keyin …», «25-dekabr soat 10 da …», «dushanba kuni … eslat». */
export function parseReminderRequest(
  message: string,
  now = new Date(),
): ReminderRequest | null {
  return parseAnyScript(
    message.trim(),
    (text): ReminderRequest | null => {
      if (!REMIND.test(text.toLowerCase())) return null;
      const spoken = parseRepeat(text);
      const parsed = parseWhen(spoken.rest, now);
      const { rest } = parsed;
      // «Har kuni kassani tekshirishni eslat» — soat aytilmasa 09:00.
      let when = parsed.when ?? (spoken.repeat ? { time: '09:00' } : null);
      if (spoken.unsupported) return { note: '', unsupportedRepeat: true };
      if (!when) return null;
      if (spoken.repeat && when.minutes != null) return null;
      if (spoken.repeatDay && when.time) {
        when = {
          time: when.time,
          dayOffset: daysToMonthDay(spoken.repeatDay, when.time, now),
        };
      }
      // «Har dushanba soat 18 da» dushanba ertalab aytilsa — bugundan.
      if (
        spoken.repeat === 'weekly' &&
        when.dayOffset === 7 &&
        when.time! >
          new Date(now.getTime() + 5 * 3_600_000).toISOString().slice(11, 16)
      ) {
        when = { time: when.time };
      }
      const who = PERSON.exec(rest);
      const person =
        who && !/^(men|biz|oz\S*|o.z\S*)$/i.test(who[1].trim())
          ? {
              name: who[1].trim(),
              note: who[3]
                .replace(/\s+/g, ' ')
                .replace(/[\s.!]+$/, '')
                .trim(),
              strict: who[2] === ':',
            }
          : null;
      const note = rest
        .replace(REMIND_WORDS, ' ')
        .replace(/(?<!\p{L})(?:menga|mening|мне)(?!\p{L})/giu, ' ')
        .replace(/[,.:;!?]+(?=\s|$)/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        // «hisobot topshirishni eslat» → «hisobot topshirish».
        .replace(/(ish|moq)ni$/, '$1');
      return {
        ...when,
        note: note.length >= 3 ? note : '',
        ...(spoken.repeat ? { repeat: spoken.repeat } : {}),
        ...(spoken.repeatDay ? { repeatDay: spoken.repeatDay } : {}),
        ...(person && person.note.length >= 3 ? { person } : {}),
      };
    },
    (r, back) => ({
      ...r,
      note: back(r.note),
      ...(r.person
        ? { person: { ...r.person, note: back(r.person.note) } }
        : {}),
    }),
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

/**
 * «Umidga ayt № 6 ni tugatsin» — Umidga «tugating» deb boradi: xodim o'zi
 * haqida uchinchi shaxsda o'qimasin. «Tayyor bo'lsin» — ish haqida, tegilmaydi.
 */
export const toYou = (text: string): string =>
  text.replace(
    // «Kelishsin», «qo'yishsin» — ko'plik: «keling», «qo'ying».
    /(?<!\p{L})([\p{L}‘'`’ʻ]{2,}?)(ish(?=sin))?sin(lar)?([\s.!]*)$/iu,
    (all, stem: string, _many: string, _p: string, end: string) =>
      /^bo[‘'`’ʻ]?l$/i.test(stem)
        ? all
        : `${stem}${/[aeiou]$/i.test(stem) ? 'ng' : 'ing'}${end}`,
  );

/** «Umid Qodirovga xabar yubor: …», «Umidga ayt ertaga erta kelsin». */
export function parseStaffMessage(message: string): StaffMessageRequest | null {
  return parseAnyScript(
    message.trim(),
    (text) => {
      const m =
        /^([^\d#№:]{2,60}?)\s*(?:ga|ka|qa)\s+(?:xabar\s+(?:yubor|yoz)|yozib\s+yubor|(?:vazifa|topshiriq)\s+(?:ber|qo.?y|yubor|yoz)|yetkaz(?=\s*:)|ayt|yoz)(?:ib qo.?y|ing|gin)?(?!\p{L})\s*([:,—-]?)\s*(.+)$/isu.exec(
          text,
        );
      if (!m) return null;
      const name = m[1].trim();
      const body = m[3].trim();
      if (body.length < 2 || /izoh|^(men|biz)$/i.test(name)) return null;
      return { name, text: toYou(body), ...(m[2] ? {} : { loose: true }) };
    },
    (r, back) => ({ ...r, name: r.name, text: back(r.text) }),
  );
}

const CALL =
  /qongiroq\S*\s+(rejalashtir(?!il|gan)|rejala(?:b|y|ng)?(?![a-z])|qoy(?!il|gan)|belgila(?!n|gan))|rejalashtir(?!il|gan)\S*\s+qongiroq|запланируй\S*.{0,20}звон|schedule (a )?call/;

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
  const said =
    /\d\s*:\s*\d|soat|\d{1,2}\s*(?:da|larda)(?!\p{L})|(?<!\p{L})(в|at)\s*\d|ertalab|tush|kech/iu;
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
