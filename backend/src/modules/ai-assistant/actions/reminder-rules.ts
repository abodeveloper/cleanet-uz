import { OrderLifecycleStatus } from '../../../common/enums';
import { foldText } from './action-text.util';

/**
 * Eslatmaning TAKRORI, surilishi va «buyurtma … bo'lganda» sharti — xodimning
 * o'z so'zidan, modelsiz: model «har dushanba» ni bir martalik eslatmaga
 * aylantirsa, buni hech kim sezmasdi. Sof.
 */
export const REMINDER_REPEATS = [
  'daily',
  'workdays',
  'weekly',
  'monthly',
] as const;
export type ReminderRepeat = (typeof REMINDER_REPEATS)[number];

export const REPEAT_UZ: Record<ReminderRepeat, string> = {
  daily: 'har kuni',
  workdays: 'har ish kuni',
  weekly: 'har hafta shu kuni',
  monthly: 'har oy shu sanada',
};

const L = '(?<![\\p{L}\\d])';
const R = '(?![\\p{L}\\d])';
const re = (src: string) => new RegExp(src, 'iu');

const DAY_UZ = 'dushanba|seshanba|chorshanba|payshanba|juma|shanba|yakshanba';
const DAY_RU =
  'понедельник|вторник|сред[уа]|четверг|пятниц[уа]|суббот[уа]|воскресенье';
const DAY_EN = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday';

/** «Har 2 soatda» — bunday takror yo'q; jimgina bir martalik bo'lib qolmasin. */
const HOURLY = re(
  `${L}har\\s+(?:(?:yarim|bir|\\d+|necha)\\s+)?(?:soat|daqiqa|minut)\\p{L}*|кажд\\p{L}+\\s+(?:\\d+\\s+)?(?:час|минут)\\p{L}*|every\\s+(?:\\d+\\s+)?(?:hour|minute)s?`,
);
const WORKDAYS = re(
  `${L}har\\s+ish\\s+kun(?:i|ida)?${R}|(?:по|кажд\\p{L}+)\\s+(?:рабочи\\p{L}+|будн\\p{L}+)(?:\\s+д\\p{L}+)?|every\\s+(?:work(?:ing)?\\s*day|weekday)`,
);
const DAILY = re(
  `${L}har\\s+kun(?:i|ida)?${R}|кажд\\p{L}+\\s+день|ежедневно|every\\s*day|daily`,
);
const MONTHLY_DAY = re(
  `${L}har\\s+oy(?:ning|da|i)?\\s+(\\d{1,2})\\s*[-–]?\\s*(?:chi)?\\s*(?:sana|kun)?(?:si|i)?(?:da|ni)?${R}|кажд\\p{L}+\\s+(?:месяц\\s+)?(\\d{1,2})(?:-?го)?\\s*числ\\p{L}*|every\\s+month\\s+on\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?`,
);
const MONTHLY = re(
  `${L}har\\s+oy(?:da|i)?${R}|кажд\\p{L}+\\s+месяц|ежемесячно|every\\s+month|monthly`,
);
const WEEKLY_DAY = re(
  `${L}har(?:\\s+hafta(?:da|ning)?)?\\s+(?=(?:${DAY_UZ})\\p{L}*)|кажд\\p{L}+\\s+(?=(?:${DAY_RU}))|every\\s+(?=(?:${DAY_EN}))`,
);
/** «Dushanba kunlari» — «har» siz ham takror. */
const WEEKLY_PLURAL = re(`${L}((?:${DAY_UZ})\\s+kun)lari(?:da)?${R}`);
const WEEKLY = re(
  `${L}har\\s+hafta(?:da)?${R}|haftada\\s+bir(?:\\s+marta)?|кажд\\p{L}+\\s+недел\\p{L}+|еженедельно|every\\s+week|weekly`,
);

export type SpokenRepeat = {
  repeat: ReminderRepeat | null;
  /** «Har oyning 31-sida» — sana; qisqa oyda oyning oxirgi kuni olinadi. */
  repeatDay?: number;
  unsupported?: boolean;
  rest: string;
};

export function parseRepeat(text: string): SpokenRepeat {
  const cut = (r: RegExp, by = ' ') => text.replace(r, by);
  if (HOURLY.test(text)) return { repeat: null, unsupported: true, rest: text };
  if (WORKDAYS.test(text)) return { repeat: 'workdays', rest: cut(WORKDAYS) };
  const md = MONTHLY_DAY.exec(text);
  if (md) {
    const day = Number(md[1] ?? md[2] ?? md[3]);
    return day >= 1 && day <= 31
      ? { repeat: 'monthly', repeatDay: day, rest: cut(MONTHLY_DAY) }
      : { repeat: null, unsupported: true, rest: text };
  }
  if (WEEKLY_DAY.test(text)) return { repeat: 'weekly', rest: cut(WEEKLY_DAY) };
  if (WEEKLY_PLURAL.test(text)) {
    return { repeat: 'weekly', rest: cut(WEEKLY_PLURAL, '$1i') };
  }
  if (WEEKLY.test(text)) return { repeat: 'weekly', rest: cut(WEEKLY) };
  if (DAILY.test(text)) return { repeat: 'daily', rest: cut(DAILY) };
  if (MONTHLY.test(text)) return { repeat: 'monthly', rest: cut(MONTHLY) };
  return { repeat: null, rest: text };
}

const DAY_MS = 86_400_000;
const TZ_MS = 5 * 3_600_000;

/** Bugundan necha kun keyin shu sana keladi (Toshkent); soati o'tgan bo'lsa — keyingi oy. */
export function daysToMonthDay(day: number, time: string, now: Date): number {
  const local = new Date(now.getTime() + TZ_MS);
  const today = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate(),
  );
  const [h, m] = time.split(':').map(Number);
  for (let i = 0; i < 2; i += 1) {
    const last = new Date(
      Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + i + 1, 0),
    );
    const at = Date.UTC(
      last.getUTCFullYear(),
      last.getUTCMonth(),
      Math.min(day, last.getUTCDate()),
    );
    if (at + (h * 60 + m) * 60_000 > local.getTime()) {
      return Math.round((at - today) / DAY_MS);
    }
  }
  return 30;
}

/** Vaqtning Toshkentdagi oy kuni — oylik takrorning langari. */
export function monthDayOf(at: Date): number {
  return new Date(at.getTime() + TZ_MS).getUTCDate();
}

/**
 * Keyingi vaqt — bazada, egallash bilan BITTA so'rovda. Server to'xtab turgan
 * bo'lsa o'tkazib yuborilganlari yig'ilib kelmaydi: birinchi kelajakdagisi
 * olinadi. Oylikda kun `repeat_day` dan: 31-yanvar → 28-fevral → 31-mart.
 */
export const NEXT_DUE_SQL = (() => {
  const local = `(r.due_at AT TIME ZONE 'Asia/Tashkent')`;
  const month = `date_trunc('month', ${local})`;
  const step = (days: number) =>
    `r.due_at + (floor(EXTRACT(EPOCH FROM now() - r.due_at) / ${days * 86400}) + 1) * interval '${days} day'`;
  return `CASE r.repeat
    WHEN 'monthly' THEN (${month} + interval '1 month'
      + (LEAST(COALESCE(r.repeat_day, EXTRACT(DAY FROM ${local})),
               EXTRACT(DAY FROM ${month} + interval '2 month' - interval '1 day')) - 1) * interval '1 day'
      + ${local}::time) AT TIME ZONE 'Asia/Tashkent'
    WHEN 'weekly' THEN ${step(7)}
    ELSE ${step(1)} END`;
})();

// ─── Eslatmani surish ─────────────────────────────────────────────────────

const NOUN = 'eslatma\\p{L}*|напомин\\p{L}*|reminder';
const VERB = `${L}sur(?:ib|gin|ing|)${R}|kechiktir|keyinga|ko.?chir|отлож|перенес|postpone|snooze|move`;
/** O'zbekchada ot oldin, ruscha va inglizchada fe'l oldin turadi. */
const MOVE = re(`(?:${NOUN}).{0,60}(?:${VERB})|(?:${VERB}).{0,40}(?:${NOUN})`);
const SHIFT = re(
  `${L}(yarim|bir|\\d{1,3})\\s*(soat|daqiqa|minut|kun)(?:ga|dan)?${R}|на\\s+(\\d{1,3})?\\s*(час|минут|д(?:ень|н))\\p{L}*`,
);

export function isMoveRequest(message: string): boolean {
  return MOVE.test(foldText(message)) || MOVE.test(message.toLowerCase());
}

/** «1 soatga sur» → 60; vaqt aytilgan bo'lsa («ertaga soat 10 ga») — `null`. */
export function moveMinutes(message: string): number | null {
  const m = SHIFT.exec(foldText(message)) ?? SHIFT.exec(message.toLowerCase());
  if (!m) return null;
  const unit = m[2] ?? m[4];
  const raw = m[1] ?? m[3];
  const n = raw === 'yarim' ? 0.5 : raw === 'bir' || !raw ? 1 : Number(raw);
  const size = /soat|час/.test(unit) ? 60 : /kun|д/.test(unit) ? 1440 : 1;
  return Math.round(n * size) || null;
}

// ─── «Buyurtma … bo'lganda» ───────────────────────────────────────────────

const S = OrderLifecycleStatus;
export type ReachTarget =
  | OrderLifecycleStatus.PENDING_INTAKE
  | OrderLifecycleStatus.WASHED
  | OrderLifecycleStatus.PACKAGED
  | OrderLifecycleStatus.OUT_FOR_DELIVERY
  | OrderLifecycleStatus.COMPLETED
  | 'paid';

const AFTER_PACK = [
  S.PACKAGED,
  S.PENDING_STORAGE,
  S.IN_STORAGE,
  S.READY_FOR_DELIVERY,
  S.OUT_FOR_DELIVERY,
  S.COMPLETED,
];
/**
 * Kutilayotgan bosqich → «yetdi» deyiladigan holatlar. Buyurtma bosqichni
 * sakrab o'tishi mumkin (omborsiz korxona), shuning uchun keyingilari ham.
 */
export const REACH_STATUSES: Record<ReachTarget, OrderLifecycleStatus[]> = {
  [S.PENDING_INTAKE]: [
    S.PENDING_INTAKE,
    S.QUEUED,
    S.WASHING,
    S.WASHED,
    S.PACKAGING,
    ...AFTER_PACK,
  ],
  [S.WASHED]: [S.WASHED, S.PACKAGING, ...AFTER_PACK],
  [S.PACKAGED]: AFTER_PACK,
  [S.OUT_FOR_DELIVERY]: [S.OUT_FOR_DELIVERY, S.COMPLETED],
  [S.COMPLETED]: [S.COMPLETED],
  // Holat emas, pul — `PAID_SQL`.
  paid: [],
};

/** To'liq to'langan (`o` — orders). Kechilgan pul ham olinadigan qoldiqni yopadi. */
export const PAID_SQL = `(o.total_amount > 0 AND o.paid_amount + o.waived_amount >= o.total_amount)`;

export const REACH_UZ: Record<ReachTarget, string> = {
  [S.PENDING_INTAKE]: 'tsexga yetib kelganda',
  [S.WASHED]: 'yuvib bo‘linganda',
  [S.PACKAGED]: 'tayyor bo‘lganda',
  [S.OUT_FOR_DELIVERY]: 'mijozga yo‘lga chiqqanda',
  [S.COMPLETED]: 'mijozga topshirilganda',
  paid: 'to‘liq to‘langanda',
};

export function isReachTarget(v: unknown): v is ReachTarget {
  return typeof v === 'string' && v in REACH_STATUSES;
}

export function hasReached(target: ReachTarget, status: string): boolean {
  return (REACH_STATUSES[target] as string[]).includes(status);
}

const WHEN_UZ = '(?:sa|ganda|gach|gandan|(?:i)?shi\\s+bilan)';
const REACH_WORDS: Array<[RegExp, ReachTarget]> = [
  [
    re(
      `(?:puli?|qarzi?|tolovi?|hisobi?)?\\s*(?:toliq\\s+)?tola(?:n|b\\s+bolin)${WHEN_UZ}|(?:pulini?|qarzini?|qarz)\\s+(?:toliq\\s+)?(?:tola|ber|yop|uz)${WHEN_UZ}|pul\\p{L}*\\s+(?:tush|kel)${WHEN_UZ}|tolov\\p{L}*\\s+(?:qil|qilin|tush|kel)${WHEN_UZ}|оплат(?:ят|ит|ил)|погас(?:ят|ит)|(?:is|gets)\\s+paid`,
    ),
    'paid',
  ],
  [
    re(
      `(?:tsex|sex)ga\\s+(?:yetib\\s+)?(?:kel|bor|topshiril|qabul\\s+qilin)${WHEN_UZ}|поступит\\s+в\\s+цех`,
    ),
    S.PENDING_INTAKE,
  ],
  [
    re(
      `yuvib\\s+bolin${WHEN_UZ}|yuvil${WHEN_UZ}|yuvilib\\s+bol${WHEN_UZ}|постира\\p{L}*|is\\s+washed`,
    ),
    S.WASHED,
  ],
  [
    re(
      `(?:yolga|yetkazishga)\\s+chiq(?:s|q)?(?:a|anda|ach|andan)?|выедет|out\\s+for\\s+delivery`,
    ),
    S.OUT_FOR_DELIVERY,
  ],
  [
    re(
      `yetkazil${WHEN_UZ}|yetkazib\\s+beril${WHEN_UZ}|mijozga\\s+(?:topshiril|yetib\\s+bor)${WHEN_UZ}|yopil${WHEN_UZ}|yakunlan${WHEN_UZ}|доставят|доставлен|is\\s+delivered`,
    ),
    S.COMPLETED,
  ],
  [
    re(
      `tayyor\\s+bol${WHEN_UZ}|tayyorlan${WHEN_UZ}|qadoqlan${WHEN_UZ}|qadoqlab\\s+bolin${WHEN_UZ}|bit${WHEN_UZ}${R}|будет\\s+готов|готов|is\\s+ready`,
    ),
    S.PACKAGED,
  ],
];
const TELL = re(
  `${L}(?:ayt|bildir|eslat|xabar\\s+(?:ber|qil|yubor)|ogohlantir)(?:ib\\s+qoy|ing|gin|ing\\p{L}*)?${R}|сообщи|скажи|напомни|дай\\s+знать|let\\s+me\\s+know|tell\\s+me|notify|remind`,
);

/** «№ 12 tayyor bo'lganda menga ayt» → `packaged`; shart yoki buyruq yo'q — `null`. */
export function parseReach(message: string): ReachTarget | null {
  for (const text of [foldText(message), message.toLowerCase()]) {
    if (!TELL.test(text)) continue;
    for (const [r, target] of REACH_WORDS) if (r.test(text)) return target;
  }
  return null;
}
