import {
  addDays,
  firstWorkingDateFrom,
  type WorkCalendar,
} from '../../common/settings/work-calendar';
import {
  businessDateKey,
  businessDayEndUtc,
  businessDayStartUtc,
} from '../../common/utils/business-time.util';
import {
  workMinutesBetween,
  type WorkClock,
} from '../../common/utils/workshop-pace.util';

/**
 * «KEYINGI KUNLAR» (egasi, 2026-12-23): qaysi kuni ish odatdagidan ko'p va buni
 * bugundan tekislasa bo'ladimi. Bitta buyurtma ulguradimi — `orderStateOf`; bu yer
 * bo'limning KUNLIK HAJMI: har gilam alohida ulgursa ham sakkiztasi bir kunda
 * ulgurmasligi mumkin.
 */

export const FORECAST_DAYS = 4;
/** «Odatda» shuncha ish kunidan keyin aytiladi: uch kunlik son aldaydi. */
export const FORECAST_MIN_DAYS = 10;

/**
 * Odatda kuniga nechta buyum tayyor bo'ladi — bo'lim ISHLAGAN kunlar medianasi.
 * Bo'sh kunlar kirmaydi: ish bo'lmagan kun bo'lim quvvatini kamaytirib ko'rsatardi.
 */
export function usualPerDay(counts: number[]): number | null {
  const s = counts.filter((n) => n > 0).sort((a, b) => a - b);
  if (s.length < FORECAST_MIN_DAYS) return null;
  const mid = s.length >> 1;
  return Math.round(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2);
}

/** Bugun va keyingi uch ISH kuni: yakshanbaga ustun ochilmaydi. */
export function forecastDays(
  calendar: WorkCalendar | null,
  today: string,
): string[] {
  const days = [today];
  while (days.length < FORECAST_DAYS) {
    days.push(firstWorkingDateFrom(calendar, addDays(days.at(-1)!, 1)));
  }
  return days;
}

/**
 * Muddat qaysi ustunga tushadi. Muddati o'tgani — bugungi ish. Dam olish kuniga
 * va'da qilingani undan OLDINGI ish kunida tugashi kerak.
 */
export function forecastDayOf(
  deadline: Date,
  days: string[],
  calendar: WorkCalendar | null,
): number | null {
  const key = businessDateKey(deadline);
  if (key <= days[0]) return 0;
  if (key >= firstWorkingDateFrom(calendar, addDays(days.at(-1)!, 1))) {
    return null;
  }
  return days.findLastIndex((d) => d <= key);
}

export type ForecastItem = {
  day: number;
  kindName: string;
  /** Eng ertasi bilan bugun tayyor bo'la oladi (quritish ham sig'adi). */
  canToday: boolean;
};

export type ForecastWarning = {
  day: number;
  count: number;
  excess: number;
  /** Shu kungi buyumlar bir turda bo'lsa — nomi, aks holda «buyum» deyiladi. */
  kindName: string | null;
  /**
   * `today` — ortiqchasi bugungi bo'sh vaqtga sig'adi; `earlier` — oldingi
   * kunlarga; `full` — sig'maydi, odam yoki muddat kerak; `start` — bugun qancha
   * vaqt qolgani noma'lum, «ulguradi» deb va'da berilmaydi.
   */
  advice: 'today' | 'earlier' | 'full' | 'start';
};

/**
 * Bugun yana nechta buyum chiqarsa bo'ladi: odatdagi kunning QOLGAN qismi, kechki
 * 17:00 da «bugun yana olti ta» deyilmasin. Ish vaqti kiritilmagan korxonada
 * `null`: kun qachon tugashi noma'lum. Dam olish kuni — 0.
 */
export function roomTodayOf(
  clock: WorkClock,
  now: Date,
  usual: number,
  done: number,
): number | null {
  if (!clock.hours) return null;
  const end = businessDayEndUtc(now);
  const shift = workMinutesBetween(clock, businessDayStartUtc(now), end);
  const left = shift ? workMinutesBetween(clock, now, end) / shift : 0;
  return Math.max(0, Math.floor(Math.min(usual - done, usual * left)));
}

/** `roomToday` — `roomTodayOf`. */
export function forecastLine(
  items: ForecastItem[],
  usual: number | null,
  roomToday: number | null,
): { counts: number[]; warning: ForecastWarning | null } {
  const counts = Array.from(
    { length: FORECAST_DAYS },
    (_, day) => items.filter((i) => i.day === day).length,
  );
  if (usual === null) return { counts, warning: null };
  let room = Math.max(0, (roomToday ?? 0) - counts[0]);
  for (let day = 1; day < FORECAST_DAYS; day++) {
    const excess = counts[day] - usual;
    if (excess > 0) {
      const own = items.filter((i) => i.day === day);
      const kinds = new Set(own.map((i) => i.kindName));
      const fits =
        room >= excess &&
        (day > 1 || own.filter((i) => i.canToday).length >= excess);
      return {
        counts,
        warning: {
          day,
          count: counts[day],
          excess,
          kindName: kinds.size === 1 ? [...kinds][0] : null,
          advice:
            day === 1 && roomToday === null
              ? 'start'
              : !fits
                ? 'full'
                : day === 1
                  ? 'today'
                  : 'earlier',
        },
      };
    }
    room -= excess;
  }
  return { counts, warning: null };
}
