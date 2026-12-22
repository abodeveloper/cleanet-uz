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
  'daqiqa|minut|min|soat|kun|hafta|минут|мин|час|дн|день|недел|hour|minute|day|week';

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
  `(?<![\\d.:])(\\d{1,2})\\.(\\d{1,2})(?:\\.(\\d{4}|\\d{2}))?(?![\\d.]|\\s*(?:mln|ming|млн|тыс))(?:\\s*(?:da|kuni)${R})?`,
);

const DAY_WORDS: Array<[RegExp, number]> = [
  [u(`${L}(?:indinga|indin|послезавтра|day after tomorrow)${R}`), 2],
  [u(`${L}(?:ertaga|ertangi|завтра|tomorrow)${R}`), 1],
  [u(`${L}(?:bugun|bugungi|сегодня|today)${R}`), 0],
];

const NOISE = u(`${L}(?:kuni|kunda)${R}`);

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
        : 1;

const numberOf = (raw: string | undefined): number => {
  if (!raw) return 1;
  return /^\d+$/.test(raw)
    ? Number(raw)
    : (NUM_WORDS[raw.replace(/[‘'`’]/g, '')] ?? 0);
};

/**
 * Vaqt va vaqt so'zlarisiz matn. Vaqt umuman aytilmagan bo'lsa `when` — null.
 * Kun aytilib, soat aytilmasa soat 09:00 (kartada ko'rinadi).
 */
export function parseWhen(
  message: string,
  now = new Date(),
): { when: SpokenWhen | null; rest: string } {
  let rest = message;
  const take = (re: RegExp): RegExpExecArray | null => {
    re.lastIndex = 0;
    const m = re.exec(rest);
    if (m) {
      rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`;
    }
    return m;
  };

  if (take(HALF_HOUR)) return { when: { minutes: 30 }, rest };
  const rel = take(REL_UZ) ?? take(REL_PRE);
  if (rel) {
    const n = numberOf(rel[1]?.toLowerCase());
    return {
      when: n > 0 ? { minutes: n * unitMinutes(rel[2].toLowerCase()) } : null,
      rest,
    };
  }

  let dayOffset: number | undefined;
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
    if (off === null) return { when: null, rest };
    dayOffset = off;
  }
  if (dayOffset === undefined) {
    const dot = take(DATE_DOT);
    if (dot) {
      const y = dot[3]
        ? Number(dot[3].length === 2 ? `20${dot[3]}` : dot[3])
        : null;
      const off = offsetOf(Number(dot[1]), Number(dot[2]) - 1, y, now);
      if (off === null || off < 0) return { when: null, rest };
      dayOffset = off;
    }
  }
  for (const [re, n] of DAY_WORDS) if (take(re)) dayOffset ??= n;
  for (const [re, wd] of WEEKDAYS) {
    if (!take(re)) continue;
    // Shu kunning o'zi aytilsa — keyingi haftadagisi: bugungisi «bugun» deyiladi.
    dayOffset ??= (wd - today(now).getUTCDay() + 7) % 7 || 7;
  }

  let part: string | undefined;
  for (const [re, t] of PARTS) if (take(re)) part ??= t;

  let time: string | undefined;
  const clock = take(CLOCK);
  if (clock) {
    if (Number(clock[1]) > 23 || Number(clock[2]) > 59) {
      return { when: null, rest };
    }
    time = `${pad(Number(clock[1]))}:${clock[2]}`;
  } else {
    const hour = take(HOUR);
    if (hour) {
      let h = Number(hour[1] ?? hour[2]);
      if (h > 23) return { when: null, rest };
      // «Soat 3 da» — ish kunidagi 15:00; «kechqurun 8» — 20:00.
      if (h >= 1 && h <= 6 && part !== '09:00') h += 12;
      else if (h < 12 && part === '18:00') h += 12;
      time = `${pad(h)}:00`;
    }
  }
  time ??= part ?? (dayOffset ? '09:00' : undefined);
  if (word || dayOffset !== undefined) take(NOISE);
  return {
    when: time ? { time, ...(dayOffset ? { dayOffset } : {}) } : null,
    rest,
  };
}
