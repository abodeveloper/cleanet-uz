/**
 * MIJOZGA aytiladigan jadval — SOF funksiya (bazaga tegmaydi). Ikki xil
 * savol, ikki xil manba — aralashtirilmaydi:
 *
 *  1. OPERATOR qachon javob beradi («hozir ochiqmi», «qachon qo'ng'iroq
 *     qiladi») — mijoz botidagi ish vaqti (`customer_bot_settings.hours`),
 *     bayram kuni yopiq. Ish vaqti kiritilmagan — sex kalendari bo'yicha.
 *  2. Gilamni OLIB KETISH / usta kelishi qaysi kun mumkin — sexning ish
 *     kalendari (`attendance_rules.workDays/holidays`, `workCalendarOf`).
 *     Kalendar kiritilmagan — bot ish vaqtidagi kunlar bo'yicha.
 * Ikkalasi ham kiritilmagan — NOMA'LUM (`known: false`): hech narsa
 * taqiqlanmaydi va aytilmaydi.
 *
 * Asosiy qoida (foydalanuvchi bilan kelishilgan, 2026-11-17): dam olish
 * kuni ham, ish vaqtidan keyin ham SO'ROV QABUL QILINADI — mijozga bugun
 * nima bo'lmasligi va eng erta qachon bo'lishi aniq aytiladi.
 */
import type { CustomerBotHours } from './customer-bot';
import { isWorkingDate, type WorkCalendar } from './work-calendar';
import { isoWeekdayOf } from './attendance-rules';

export type ScheduleDayRef = {
  /** `YYYY-MM-DD` (Toshkent). */
  date: string;
  /** 1 = dushanba … 7 = yakshanba. */
  weekday: number;
  /** Bugundan necha kun keyin (0 — bugun). */
  offset: number;
};

export type CustomerSchedule = {
  /** Jadval umuman kiritilganmi (soat yoki kalendar). */
  known: boolean;
  today: ScheduleDayRef & {
    /** Operator bugun ishlaydimi (bot ish vaqti, bayram). */
    operatorDay: boolean;
    /** Sex bugun ishlaydimi (olib ketish mumkin bo'lgan kun). */
    workshopDay: boolean;
    /** Bayram nomi (kalendarda bo'lsa). */
    holiday: string | null;
    /**
     * Operator ish kunida soatga nisbatan: `before` / `open` / `after`.
     * Soat kiritilmagan yoki operator dam oladi — `null`.
     */
    phase: 'before' | 'open' | 'after' | null;
  };
  /** Operator hozir ishdami; noma'lum — `null`. */
  openNow: boolean | null;
  /** Operator yopiq bo'lsa — keyingi ochilish (`minute` noma'lum — `null`). */
  next: (ScheduleDayRef & { minute: number | null }) | null;
  /** Bugun olib ketish / usta kelishini taklif qilish mumkinmi. */
  canToday: boolean;
  /** Ertaga sex ishlaydimi. */
  canTomorrow: boolean;
  tomorrow: ScheduleDayRef;
  /** Olib ketish mumkin bo'lgan ENG ERTA kun (noma'lum — `null`). */
  earliestPickup: ScheduleDayRef | null;
};

/** Toshkent (UTC+5) bo'yicha sana va kun daqiqasi. */
function tashkentNow(at: Date): { date: string; minute: number } {
  const local = new Date(at.getTime() + 5 * 60 * 60_000);
  return {
    date: local.toISOString().slice(0, 10),
    minute: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

function shift(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Bir necha haftalik bayram ham sig'sin, lekin cheksiz qidirilmasin. */
const SEARCH_DAYS = 21;

export function customerSchedule(input: {
  hours: CustomerBotHours | null;
  calendar: WorkCalendar | null;
  /** Bayram nomlari (`date → name`). */
  holidayNames?: Record<string, string>;
  at?: Date;
}): CustomerSchedule {
  const { hours, calendar } = input;
  const now = tashkentNow(input.at ?? new Date());
  const known = !!hours || !!calendar;
  const inHoursDays = (date: string) =>
    !hours || (hours.days as number[]).includes(isoWeekdayOf(date));
  const isHoliday = (date: string) => !!calendar?.holidays.includes(date);
  // 1) Operator: bot ish vaqti (bayramda yopiq); soatsiz — sex kalendari.
  const operatorWorks = (date: string) =>
    hours
      ? inHoursDays(date) && !isHoliday(date)
      : isWorkingDate(calendar, date);
  // 2) Sex (olib ketish kuni): kalendar; kalendarsiz — bot ish kunlari.
  const workshopWorks = (date: string) =>
    calendar ? isWorkingDate(calendar, date) : inHoursDays(date);
  const ref = (offset: number): ScheduleDayRef => {
    const date = shift(now.date, offset);
    return { date, weekday: isoWeekdayOf(date), offset };
  };

  const operatorDay = operatorWorks(now.date);
  const workshopDay = workshopWorks(now.date);
  const holiday =
    isHoliday(now.date) && input.holidayNames
      ? (input.holidayNames[now.date] ?? null)
      : null;
  const phase =
    !hours || !operatorDay
      ? null
      : now.minute < hours.open
        ? 'before'
        : now.minute < hours.close
          ? 'open'
          : 'after';
  const openNow = !known ? null : hours ? phase === 'open' : operatorDay;

  let next: CustomerSchedule['next'] = null;
  if (known && !openNow) {
    if (operatorDay && phase === 'before') {
      next = { ...ref(0), minute: hours!.open };
    } else {
      for (let d = 1; d <= SEARCH_DAYS; d++) {
        const r = ref(d);
        if (operatorWorks(r.date)) {
          next = { ...r, minute: hours?.open ?? null };
          break;
        }
      }
    }
  }

  // Bugun: sex ishlaydi VA bugungi ish vaqti tugamagan (kechqurun «bugun»
  // olib ketishni kelishadigan odam yo'q).
  const canToday = !known || (workshopDay && phase !== 'after');
  const canTomorrow = !known || workshopWorks(ref(1).date);
  let earliestPickup: ScheduleDayRef | null = null;
  if (known) {
    if (canToday) earliestPickup = ref(0);
    else {
      for (let d = 1; d <= SEARCH_DAYS; d++) {
        if (workshopWorks(ref(d).date)) {
          earliestPickup = ref(d);
          break;
        }
      }
    }
  }

  return {
    known,
    today: { ...ref(0), operatorDay, workshopDay, holiday, phase },
    openNow,
    next,
    canToday,
    canTomorrow,
    tomorrow: ref(1),
    earliestPickup,
  };
}

const WEEKDAY: Record<'uz' | 'ru', string[]> = {
  uz: [
    'dushanba',
    'seshanba',
    'chorshanba',
    'payshanba',
    'juma',
    'shanba',
    'yakshanba',
  ],
  ru: [
    'понедельник',
    'вторник',
    'среда',
    'четверг',
    'пятница',
    'суббота',
    'воскресенье',
  ],
};
const MONTH: Record<'uz' | 'ru', string[]> = {
  uz: [
    'yanvar',
    'fevral',
    'mart',
    'aprel',
    'may',
    'iyun',
    'iyul',
    'avgust',
    'sentabr',
    'oktabr',
    'noyabr',
    'dekabr',
  ],
  ru: [
    'января',
    'февраля',
    'марта',
    'апреля',
    'мая',
    'июня',
    'июля',
    'августа',
    'сентября',
    'октября',
    'ноября',
    'декабря',
  ],
};

/** Kabinetning inglizcha ko'rinishi uchun (bot uz/ru da qoladi). */
export type ScheduleTextLocale = 'uz' | 'ru' | 'en';
const EN_WEEKDAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const EN_MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function weekdayName(weekday: number, locale: ScheduleTextLocale): string {
  if (locale === 'en') return EN_WEEKDAY[weekday - 1] ?? '';
  return WEEKDAY[locale][weekday - 1] ?? '';
}

function clock(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

/**
 * Kun nomi mijoz aytadigandek: «bugun», «ertaga (dushanba)»,
 * «dushanba, 24-noyabr» (ru: «понедельник, 24 ноября»).
 */
export function dayText(d: ScheduleDayRef, locale: ScheduleTextLocale): string {
  const wd = weekdayName(d.weekday, locale);
  if (locale === 'en') {
    if (d.offset === 0) return 'today';
    if (d.offset === 1) return `tomorrow (${wd})`;
    const [, em, eday] = d.date.split('-').map(Number);
    return `${wd}, ${EN_MONTH[em - 1]} ${eday}`;
  }
  if (d.offset === 0) return locale === 'ru' ? 'сегодня' : 'bugun';
  if (d.offset === 1) {
    return locale === 'ru' ? `завтра (${wd})` : `ertaga (${wd})`;
  }
  const [, m, day] = d.date.split('-').map(Number);
  return locale === 'ru'
    ? `${wd}, ${day} ${MONTH.ru[m - 1]}`
    : `${wd}, ${day}-${MONTH.uz[m - 1]}`;
}

/** ru: «во вторник, 24 ноября» — predlog faqat hafta kuniga. */
function ruOn(d: ScheduleDayRef): string {
  const plain = dayText(d, 'ru');
  if (d.offset < 2) return plain;
  const acc = plain
    .replace(/^среда/, 'среду')
    .replace(/^пятница/, 'пятницу')
    .replace(/^суббота/, 'субботу');
  return `${d.weekday === 2 ? 'во' : 'в'} ${acc}`;
}

/**
 * Operator qachon qo'ng'iroq qiladi — TO'LIQ jumla, soat noma'lum bo'lsa
 * ham grammatik: «Operator ertaga (dushanba) 09:00 dan keyin qo'ng'iroq
 * qiladi» / «Operator ertaga (dushanba) qo'ng'iroq qiladi».
 */
export function operatorCallText(
  next: NonNullable<CustomerSchedule['next']>,
  locale: ScheduleTextLocale,
): string {
  if (locale === 'en') {
    const at = next.minute == null ? '' : ` after ${clock(next.minute)}`;
    return `The operator will call ${dayText(next, 'en')}${at}.`;
  }
  if (locale === 'ru') {
    const at = next.minute == null ? '' : ` с ${clock(next.minute)}`;
    return `Оператор позвонит ${ruOn(next)}${at}.`;
  }
  const day = dayText(next, 'uz');
  const sep = next.offset >= 2 ? ',' : '';
  return next.minute == null
    ? `Operator ${day} qo‘ng‘iroq qiladi.`
    : `Operator ${day}${sep} ${clock(next.minute)} dan keyin qo‘ng‘iroq qiladi.`;
}

/** Keyingi ochilish — qisqa: «ertaga (dushanba) 09:00», «dushanba, 23-noyabr». */
export function nextOpenText(
  next: NonNullable<CustomerSchedule['next']>,
  locale: 'uz' | 'ru',
): string {
  const day = dayText(next, locale);
  if (next.minute == null) return day;
  return `${day}${next.offset >= 2 ? ',' : ''} ${clock(next.minute)}`;
}

function dayOffText(d: ScheduleDayRef, locale: ScheduleTextLocale): string {
  const wd = weekdayName(d.weekday, locale);
  if (locale === 'en') {
    return d.offset === 1 ? `Tomorrow (${wd}) is a day off` : `Today (${wd}) is a day off`;
  }
  if (d.offset === 1) {
    return locale === 'ru'
      ? `Завтра (${wd}) — выходной`
      : `Ertaga (${wd}) — dam olish kuni`;
  }
  return locale === 'ru'
    ? `Сегодня ${wd} — выходной`
    : `Bugun ${wd} — dam olish kuni`;
}

function holidayText(name: string, locale: ScheduleTextLocale): string {
  if (locale === 'en') return `Today is a holiday — ${name}`;
  return locale === 'ru'
    ? `Сегодня праздник — ${name}`
    : `Bugun bayram — ${name}`;
}

/**
 * Operator nega hozir yopiq — bitta jumla: «Bugun yakshanba — dam olish
 * kuni», «Bugun bayram — Mustaqillik kuni», «Bugungi ish vaqti tugagan»,
 * «Ish vaqti hali boshlanmagan». Ochiq yoki noma'lum — `null`.
 */
export function closedReasonText(
  s: CustomerSchedule,
  locale: ScheduleTextLocale,
): string | null {
  if (!s.known || s.openNow !== false) return null;
  if (s.today.holiday) return holidayText(s.today.holiday, locale);
  if (!s.today.operatorDay) return dayOffText(s.today, locale);
  if (locale === 'en') {
    return s.today.phase === 'after' ? 'Working hours are over for today' : 'Working hours have not started yet';
  }
  if (s.today.phase === 'after') {
    return locale === 'ru'
      ? 'Рабочее время на сегодня закончилось'
      : 'Bugungi ish vaqti tugagan';
  }
  return locale === 'ru'
    ? 'Рабочее время ещё не началось'
    : 'Ish vaqti hali boshlanmagan';
}

/**
 * Nega «bugun» / «ertaga» olib ketish taklif qilinmaydi — sex kalendari
 * bo'yicha: «Bugun yakshanba — dam olish kuni. Eng erta — ertaga
 * (dushanba).» Hammasi mumkin yoki noma'lum — `null`.
 */
export function pickupLimitText(
  s: CustomerSchedule,
  locale: ScheduleTextLocale,
): string | null {
  if (!s.known) return null;
  const parts: string[] = [];
  if (!s.canToday) {
    parts.push(
      s.today.holiday
        ? holidayText(s.today.holiday, locale)
        : !s.today.workshopDay
          ? dayOffText(s.today, locale)
          : locale === 'ru'
            ? 'Рабочее время на сегодня закончилось'
            : locale === 'en'
              ? 'Working hours are over for today'
              : 'Bugungi ish vaqti tugagan',
    );
    if (s.earliestPickup) {
      const day = dayText(s.earliestPickup, locale);
      parts.push(
        locale === 'ru' ? `Самое раннее — ${day}` : locale === 'en' ? `Earliest — ${day}` : `Eng erta — ${day}`,
      );
    }
  } else if (!s.canTomorrow) {
    parts.push(dayOffText(s.tomorrow, locale));
  }
  return parts.length ? `${parts.join('. ')}.` : null;
}

/**
 * Mijoz tanlagan kun bo'ladigan kunmi: dam olish kuni «bugun» (eski tugma,
 * Kabinet, AI) — «qo'ng'iroqda kelishiladi» ga tushadi. Operatorga
 * bo'lmaydigan va'da yetib bormasin.
 */
export function feasibleWhen<W extends 'today' | 'tomorrow' | 'agree'>(
  when: W,
  s: CustomerSchedule,
): W | 'agree' {
  if (when === 'today' && !s.canToday) return 'agree';
  if (when === 'tomorrow' && !s.canTomorrow) return 'agree';
  return when;
}
