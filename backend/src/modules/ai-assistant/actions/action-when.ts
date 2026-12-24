import { foldText } from './action-text.util';
import { dayHour, plainTime, saysNight } from './spoken-time';
import type { TimeWindowKind } from '../../../common/utils/time-window.util';

/**
 * Xodim aytgan VAQT: «ertaga ertalab», «25-dekabr soat 10 da», «dushanba
 * kuni», «yarim soatdan keyin», «через 30 минут». Bitta joyda — eslatma ham,
 * qo'ng'iroq rejasi ham shundan. Ilgari «25-dekabr soat 10 da eslat» dagi
 * sana jimgina tashlanib, eslatma eng yaqin 10:00 ga qo'yilardi (2026-12-22).
 *
 * Kirish — kichik harfli matn: o'zbekcha lotinda (apostrof ixtiyoriy) yoki
 * ruscha/inglizcha asl yozuvda. Sof.
 */
export type SpokenWhen = {
  /** Hozirdan N daqiqa keyin. */
  minutes?: number;
  /** `HH:MM` (Toshkent). */
  time?: string;
  /** Bugundan necha kun keyin (1 — ertaga); bugun yoki aytilmagan — yo'q. */
  dayOffset?: number;
};

const L = '(?<![\\p{L}\\d])';
const R = '(?![\\p{L}\\d])';
const u = (src: string) => new RegExp(src, 'giu');

const NUM_WORDS: Record<string, number> = {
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
  yigirma: 20,
  ottiz: 30,
  qirq: 40,
  ellik: 50,
};
const NUM = `\\d{1,4}|bir|ikki|uch|to[‘'\`’]?rt|besh|olti|yetti|sakkiz|to[‘'\`’]?qqiz|o[‘'\`’]?n|yigirma|o[‘'\`’]?ttiz|qirq|ellik`;
const UNIT =
  'daqiqa|minut|min|soat|kun|hafta|oy|yil|минут|мин|час|дн|день|недел|месяц|год|hour|minute|day|week|month|year';

const REL_UZ = u(
  `${L}(${NUM})\\s*(${UNIT})\\p{L}*\\s*(?:keyin|so[‘'\`’]?ng|o[‘'\`’]?t(?:ib|gach)|later)${R}`,
);
const REL_PRE = u(`${L}(?:через|in)\\s+(\\d{1,4})?\\s*(${UNIT})\\p{L}*`);
const HALF_HOUR = u(
  `${L}(?:yarim soat(?:dan)?\\s*(?:keyin|so[‘'\`’]?ng)|через полчаса|in half an hour)${R}`,
);

const CLOCK = u(
  `(?:${L}(?:soat|в|at)\\s*)?(?<![\\d.:])(\\d{1,2}):(\\d{2})(?!\\d)(?:\\s*(?:da|ga|larda)${R})?`,
);
const HOUR = u(
  `${L}(?:soat|at)\\s*(\\d{1,2})(?![\\d:])(?:\\s*(?:da|ga|larda)${R})?|${L}в\\s*(\\d{1,2})(?:\\s*час\\p{L}*)?${R}(?!\\s*[.]?\\p{L}*(?:янв|фев|мар|апр|мая|июн|июл|авг|сен|окт|ноя|дек))`,
);

const PARTS: Array<[RegExp, string]> = [
  [u(`${L}(?:ertalab|tongda|утром|in the morning)${R}`), '09:00'],
  [u(`${L}(?:tushlikda|tushda|peshinda|днем|днём|at noon)${R}`), '13:00'],
  [u(`${L}(?:kechqurun|kechki|kechga|вечером|in the evening)${R}`), '18:00'],
];

const WEEKDAYS: Array<[RegExp, number]> = [
  [u(`${L}(?:yakshanba|воскресень[ея]|sunday)\\p{L}*`), 0],
  [u(`${L}(?:dushanba|понедельник|monday)\\p{L}*`), 1],
  [u(`${L}(?:seshanba|вторник|tuesday)\\p{L}*`), 2],
  [u(`${L}(?:chorshanba|сред[ау]|wednesday)${R}\\p{L}*`), 3],
  [u(`${L}(?:payshanba|четверг|thursday)\\p{L}*`), 4],
  [u(`${L}(?:juma|пятниц|friday)(?!n)\\p{L}*`), 5],
  [u(`${L}(?:shanba|суббот|saturday)\\p{L}*`), 6],
];

const MONTHS =
  'yanvar|fevral|mart|aprel|may|iyun|iyul|avgust|sentabr|oktabr|noyabr|dekabr';
const MONTHS_RU = 'янв|фев|мар|апр|ма[йя]|июн|июл|авг|сен|окт|ноя|дек';
const DATE_WORD = u(
  `${L}(\\d{1,2})\\s*[-–]?\\s*(${MONTHS}|${MONTHS_RU})\\p{L}*`,
);
const DATE_DOT = u(
  `(?<![\\d.:])(\\d{1,2})\\.(0?[1-9]|1[0-2])(?:\\.(\\d{4}|\\d{2}))?(?![\\d.]|\\s*(?:mln|ming|млн|тыс))(?:\\s*(?:da|kuni)${R})?`,
);

const DAY_WORDS: Array<[RegExp, number]> = [
  [
    u(`${L}(?:indinga|indin|ertadan keyin|послезавтра|day after tomorrow)${R}`),
    2,
  ],
  [u(`${L}(?:ertaga|ertangi|завтра|tomorrow)${R}`), 1],
  [u(`${L}(?:bugun|bugungi|сегодня|today)${R}`), 0],
];

const NOISE = u(`${L}(?:kuni|kunda)${R}`);

/**
 * «Ertaga 10 da» — «soat» so'zisiz. Faqat kun so'zidan keyin: «Chilonzor
 * 10 da turadi» manzil bo'lib qolsin. Eslatma va qo'ng'iroqda ilgari yo'q edi:
 * «ertaga 11 da» 09:00 / 10:00 bo'lib qolardi (2026-12-25).
 */
const DAY_THEN_HOUR = u(
  `${L}((?:bugun|ertaga|indinga|\\p{L}*shanba|juma|\\d{1,2}\\s*[-–]?\\s*(?:${MONTHS}))(?:\\s+kuni)?)\\s+(\\d{1,2}\\s*(?:da|larda))${R}`,
);

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');

/** Toshkent kalendar kuni — UTC yarim tuni sifatida (faqat kun farqi uchun). */
function today(now: Date): Date {
  const d = new Date(now.getTime() + 5 * 3_600_000);
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
}

/** Aytilgan kun-oy; o'tib ketgan bo'lsa — keyingi yil. Yo'q sana — `null`. */
function offsetOf(
  day: number,
  month: number,
  year: number | null,
  now: Date,
): number | null {
  const base = today(now);
  const at = (y: number) => new Date(Date.UTC(y, month, day));
  let d = at(year ?? base.getUTCFullYear());
  if (d.getUTCMonth() !== month || d.getUTCDate() !== day) return null;
  if (year == null && d < base) d = at(base.getUTCFullYear() + 1);
  return Math.round((d.getTime() - base.getTime()) / DAY_MS);
}

const unitMinutes = (unit: string): number =>
  /soat|час|hour/.test(unit)
    ? 60
    : /kun|дн|день|day/.test(unit)
      ? 1440
      : /hafta|недел|week/.test(unit)
        ? 7 * 1440
        : /oy|месяц|month/.test(unit)
          ? 30 * 1440
          : /yil|год|year/.test(unit)
            ? 365 * 1440
            : 1;

const numberOf = (raw: string | undefined): number => {
  if (!raw) return 1;
  return /^\d+$/.test(raw)
    ? Number(raw)
    : (NUM_WORDS[raw.replace(/[‘'`’]/g, '')] ?? 0);
};

type Take = (re: RegExp) => RegExpExecArray | null;

/** Aytilgan KUN. `invalid` — «31-fevral» yoki o'tgan sana: taxmin qilinmaydi. */
function takeDay(
  take: Take,
  now: Date,
): { offset?: number; invalid?: boolean; said: boolean } {
  let offset: number | undefined;
  const word = take(DATE_WORD);
  if (word) {
    const m = word[2].toLowerCase();
    const uz = MONTHS.split('|').indexOf(m);
    const month =
      uz >= 0
        ? uz
        : [
            'янв',
            'фев',
            'мар',
            'апр',
            'ма',
            'июн',
            'июл',
            'авг',
            'сен',
            'окт',
            'ноя',
            'дек',
          ].findIndex((x) => (x === 'ма' ? /^ма[йя]$/.test(m) : m === x));
    const off = offsetOf(Number(word[1]), month, null, now);
    // «31-fevral» — jimgina boshqa kunga qo'yilmaydi, vaqt so'raladi.
    if (off === null) return { invalid: true, said: true };
    offset = off;
  }
  if (offset === undefined) {
    const dot = take(DATE_DOT);
    if (dot) {
      const y = dot[3]
        ? Number(dot[3].length === 2 ? `20${dot[3]}` : dot[3])
        : null;
      const off = offsetOf(Number(dot[1]), Number(dot[2]) - 1, y, now);
      if (off === null || off < 0) return { invalid: true, said: true };
      offset = off;
    }
  }
  for (const [re, n] of DAY_WORDS) if (take(re)) offset ??= n;
  for (const [re, wd] of WEEKDAYS) {
    if (!take(re)) continue;
    // Shu kunning o'zi aytilsa — keyingi haftadagisi: bugungisi «bugun» deyiladi.
    offset ??= (wd - today(now).getUTCDay() + 7) % 7 || 7;
  }

  if (word || offset !== undefined) take(NOISE);
  return { offset, said: !!word || offset !== undefined };
}

/** Matndan topilganni kesib oladigan o'quvchi — har qoida bir marta ishlaydi. */
function reader(text: string): { take: Take; rest: () => string } {
  let rest = text;
  return {
    rest: () => rest,
    take: (re) => {
      re.lastIndex = 0;
      const m = re.exec(rest);
      if (m) {
        rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`;
      }
      return m;
    },
  };
}

/**
 * Vaqt va vaqt so'zlarisiz matn. Vaqt umuman aytilmagan bo'lsa `when` — null.
 * Kun aytilib, soat aytilmasa soat 09:00 (kartada ko'rinadi).
 */
export function parseWhen(
  message: string,
  now = new Date(),
): { when: SpokenWhen | null; rest: string } {
  const night = saysNight(message);
  const r = reader(plainTime(message).replace(DAY_THEN_HOUR, '$1 soat $2'));
  const { take } = r;

  if (take(HALF_HOUR)) return { when: { minutes: 30 }, rest: r.rest() };
  const rel = take(REL_UZ) ?? take(REL_PRE);
  if (rel) {
    const n = numberOf(rel[1]?.toLowerCase());
    return {
      when: n > 0 ? { minutes: n * unitMinutes(rel[2].toLowerCase()) } : null,
      rest: r.rest(),
    };
  }

  const day = takeDay(take, now);
  if (day.invalid) return { when: null, rest: r.rest() };
  const dayOffset = day.offset;

  let part: string | undefined;
  for (const [re, t] of PARTS) if (take(re)) part ??= t;

  let time: string | undefined;
  const clock = take(CLOCK);
  if (clock) {
    if (Number(clock[1]) > 23 || Number(clock[2]) > 59) {
      return { when: null, rest: r.rest() };
    }
    const h = dayHour(clock[1], {
      morning: part === '09:00',
      evening: part === '18:00',
      night,
      literalZero: true,
    });
    time = `${pad(h)}:${clock[2]}`;
  } else {
    const hour = take(HOUR);
    if (hour) {
      const raw = hour[1] ?? hour[2];
      if (Number(raw) > 23) return { when: null, rest: r.rest() };
      // «Soat 3 da» — ish kunidagi 15:00; «kechqurun 8» — 20:00.
      const h = dayHour(raw, {
        morning: part === '09:00',
        evening: part === '18:00',
        night,
      });
      time = `${pad(h)}:00`;
    }
  }
  time ??= part ?? (dayOffset ? '09:00' : undefined);
  return {
    when: time ? { time, ...(dayOffset ? { dayOffset } : {}) } : null,
    rest: r.rest(),
  };
}

/**
 * O'zbekcha vaqt `foldText` da, ruscha va inglizcha asl yozuvda o'qiladi.
 * Ko'proq so'zni TUSHUNGAN o'qish olinadi: birinchisi olinganda «завтра в
 * 15:00» dan faqat soat qolib, buyurtma BUGUNGA ko'chardi (2026-12-24).
 */
export function readEither<T extends { rest: string }>(
  message: string,
  read: (text: string) => T,
): T {
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
  const [folded, lower] = [foldText(message), message.toLowerCase()].map(
    (text) => {
      const r = read(text);
      return { r, understood: words(text) - words(r.rest) };
    },
  );
  return lower.understood > folded.understood ? lower.r : folded.r;
}

// ─── Kelishilgan ORALIQ (olib ketish, tashrif) ─────────────────────────────

/** Mijoz aytgan vaqt — `time-window.util.ts` dagi to'rt tur bilan bir xil. */
export type SpokenWindow = { kind: TimeWindowKind; at: Date; end: Date | null };

const HM = '(\\d{1,2})(?:[:.](\\d{2}))?';
const BETWEEN = [
  // «14:00-17:00», «soat 14-17»
  u(
    `${L}(?:soat\\s*)?(\\d{1,2}):(\\d{2})\\s*[-–—]\\s*${HM}(?:\\s*(?:gacha|da))?${R}`,
  ),
  u(
    `${L}soat(?:lar)?\\s*${HM}\\s*[-–—]\\s*${HM}(?:\\s*(?:gacha|da|larda))?${R}`,
  ),
  // «14 dan 17 gacha», «2 bilan 5 orasida»
  u(
    `${L}(?:soat\\s*)?${HM}\\s*(?:dan|bilan|lar\\s*bilan|[-–—])\\s*(?:soat\\s*)?${HM}\\s*(?:gacha|lar\\s*oras\\p{L}*|ning\\s*oras\\p{L}*|oras\\p{L}*|oralig\\p{L}*)`,
  ),
  u(`${L}(?:с|между|between|from)\\s*${HM}\\s*(?:до|и|and|to)\\s*${HM}${R}`),
];
const UNTIL = u(
  `${L}(?:soat\\s*)?${HM}\\s*(?:largacha|gacha)${R}|${L}(?:до|by|before)\\s*${HM}${R}`,
);
const AFTER = u(
  `${L}(?:soat\\s*)?${HM}\\s*(?:lardan|dan)\\s*(?:keyin|so[‘'\`’]?ng)${R}|${L}после\\s*${HM}${R}`,
);
/** Oraliqlar formadagi tez tanlov bilan bir xil (`RANGE_PRESETS`). */
const DAY_PARTS: Array<[RegExp, string, string]> = [
  [
    u(
      `${L}(?:tushgacha|tushdan oldin|ertalab|ertalabdan|tongda|утром|до обеда|in the morning)${R}`,
    ),
    '09:00',
    '13:00',
  ],
  [
    u(
      `${L}(?:tushdan (?:keyin|so[‘'\`’]?ng)|tushda|tushlikda|peshinda|peshindan keyin|после обеда|дн[её]м|in the afternoon)${R}`,
    ),
    '13:00',
    '18:00',
  ],
  [
    u(`${L}(?:kechqurun|kechki(?:ga|da)?|kechga|вечером|in the evening)${R}`),
    '18:00',
    '21:00',
  ],
];
const ALL_DAY = u(
  `${L}(?:kun(?:i)? davomida|kun bo[‘'\`’]?yi|istalgan vaqt\\p{L}*|в течение дня|any ?time)${R}`,
);
const NOW_WORD = u(`${L}(?:hoziroq|hozir|сейчас|right now)${R}`);

/** «Soat 3» — 15:00; «ertalab» aytilgan bo'lsa 6 dan boshlab o'zi. */
const clockOf = (
  h: string | undefined,
  m: string | undefined,
  evening = false,
): string | null => {
  let hour = Number(h);
  const min = Number(m ?? 0);
  if (h === undefined || hour > 23 || min > 59) return null;
  if (hour >= 1 && hour <= 6) hour += 12;
  else if (evening && hour < 12) hour += 12;
  return `${pad(hour)}:${pad(min)}`;
};

/**
 * Olib ketish vaqti ORALIQ bo'lib: «ertaga» — kun davomida, «ertalab» —
 * 09:00–13:00, «14 gacha», «2 bilan 5 orasida», «soat 10 da» — aniq. Kun
 * aytilmay soat aytilsa — eng yaqin kelasi (kartada ko'rinadi). `past` —
 * aytilgan vaqt o'tib ketgan yoki yo'q sana: qayta so'raladi. `allowNow` —
 * «hozir» faqat vaqt so'ralgan joyda vaqt («hozir buyurtma och» — yo'q).
 */
export function parseWindow(
  message: string,
  now = new Date(),
  allowNow = false,
): {
  window: SpokenWindow | null;
  past: boolean;
  rest: string;
  /** Kun aytilgan; yo'q bo'lsa tuzatishda oldingi kun saqlanadi. */
  daySaid?: boolean;
} {
  const night = saysNight(message);
  const r = reader(
    plainTime(message)
      // «Soat 14.30» — nuqta bilan yozilgan soat.
      .replace(/(soat\s*\d{1,2})\.(\d{2})/gi, '$1:$2')
      .replace(DAY_THEN_HOUR, '$1 soat $2')
      .replace(
        allowNow
          ? /^\s*(\d{1,2}\s*(?:da|larda|ga|larga)?)(?=\s*(?:$|o[‘'`’]?zgar|qil|bo[‘'`’]?ls|qo[‘'`’]?y))/i
          : /$^/,
        'soat $1',
      ),
  );
  const { take } = r;
  let day: ReturnType<typeof takeDay> | null = null;
  const none = (past = false) => ({ window: null, past, rest: r.rest() });
  const instant = (offset: number, time: string): Date => {
    const [h, m] = time.split(':').map(Number);
    return new Date(
      today(now).getTime() + offset * DAY_MS + (h * 60 + m - 300) * 60_000,
    );
  };
  const wholeDay = (offset: number) =>
    done({
      kind: 'day',
      at: instant(offset, '00:00'),
      end: new Date(instant(offset + 1, '00:00').getTime() - 1),
    });
  const done = (window: SpokenWindow) => {
    const limit = window.end ?? new Date(window.at.getTime() + 15 * 60_000);
    return limit <= now
      ? none(true)
      : { window, past: false, rest: r.rest(), daySaid: day?.said ?? true };
  };

  if (take(HALF_HOUR)) {
    return done({
      kind: 'exact',
      at: new Date(now.getTime() + 30 * 60_000),
      end: null,
    });
  }
  const rel = take(REL_UZ) ?? take(REL_PRE);
  if (rel) {
    const n = numberOf(rel[1]?.toLowerCase());
    const min = n * unitMinutes(rel[2].toLowerCase());
    if (min <= 0) return none();
    // «2 kundan keyin» — kun aytilgan, soat emas.
    if (min >= 1440) return wholeDay(Math.round(min / 1440));
    return done({
      kind: 'exact',
      at: new Date(now.getTime() + min * 60_000),
      end: null,
    });
  }

  day = takeDay(take, now);
  // «12-dekabr» o'tib ketgan bo'lsa keyingi yilga tushadi — olib ketish emas.
  if (day.invalid || (day.offset ?? 0) > 180) return none(true);
  // Kun aytilmasa: bugun o'tib ketgan bo'lsa — ertaga.
  const at = (build: (offset: number) => SpokenWindow) => {
    const first = build(day.offset ?? 0);
    const limit = first.end ?? new Date(first.at.getTime() + 15 * 60_000);
    return done(day.offset === undefined && limit <= now ? build(1) : first);
  };

  for (const re of BETWEEN) {
    const m = take(re);
    if (!m) continue;
    const from = clockOf(m[1], m[2]);
    const to = clockOf(m[3], m[4]);
    if (!from || !to || to <= from) return none(true);
    return at((o) => ({
      kind: 'range',
      at: instant(o, from),
      end: instant(o, to),
    }));
  }
  const until = take(UNTIL);
  if (until) {
    const to = clockOf(until[1] ?? until[3], until[2] ?? until[4]);
    if (!to) return none(true);
    return at((o) => ({
      kind: 'until',
      at: instant(o, '00:00'),
      end: instant(o, to),
    }));
  }
  const after = take(AFTER);
  if (after) {
    const from = clockOf(after[1] ?? after[3], after[2] ?? after[4]);
    if (!from) return none(true);
    return at((o) => ({
      kind: 'range',
      at: instant(o, from),
      end: instant(o, from < '21:00' ? '21:00' : '23:59'),
    }));
  }

  let part: [string, string] | null = null;
  for (const [re, from, to] of DAY_PARTS) {
    if (take(re)) part ??= [from, to];
  }
  const clock = take(CLOCK);
  const hour = clock ? null : take(HOUR);
  if (clock || hour) {
    const h = clock ? clock[1] : (hour![1] ?? hour![2]);
    const morning = part?.[0] === '09:00';
    const min = clock?.[2] ?? '00';
    const time =
      Number(h) > 23 || Number(min) > 59
        ? null
        : `${pad(dayHour(h, { morning, evening: part?.[0] === '18:00', night }))}:${min}`;
    if (!time) return none(true);
    return at((o) => ({ kind: 'exact', at: instant(o, time), end: null }));
  }
  if (part) {
    const [from, to] = part;
    return at((o) => ({
      kind: 'range',
      at: instant(o, from),
      end: instant(o, to),
    }));
  }
  const allDay = take(ALL_DAY);
  if (day.said || allDay || (allowNow && take(NOW_WORD)))
    return wholeDay(day.offset ?? 0);
  return none();
}

/** Aytilgan paytning lahzasi (Toshkent); faqat kun aytilsa — 10:00. O'tgani — `null`. */
export function resolveCallAt(w: SpokenWhen, now = new Date()): Date | null {
  if (w.minutes != null) return new Date(now.getTime() + w.minutes * 60_000);
  const [h, m] = (w.time ?? '10:00').split(':').map(Number);
  const at = (offset: number) =>
    new Date(
      today(now).getTime() + offset * DAY_MS + (h * 60 + m - 300) * 60_000,
    );
  const said = at(w.dayOffset ?? 0);
  if (said > now) return said;
  return w.dayOffset == null ? at(1) : null;
}
