import type { PaydayPart } from './types';
import {
  isPayoutDue,
  mergePayoutParts,
  nextPayoutDay,
  payoutPeriodEndDay,
  type PayoutSchedule,
} from './payout-rhythm';

/**
 * «Maosh berish» sahifasi — qator NIMA UCHUN to'lanayotgani, ODDIY gap
 * bilan: «19–25 sentabr ish haqi», «5–25 sentabr ish haqi · 3 hafta»,
 * «Avgust oyligi», «Ishlagan kunlari».
 *
 * Ilgari qatorda «Oylik · 31 avgustgacha», «Ish haqi · 25 sentabrgacha»
 * chiplari turardi va foydalanuvchi «bugun oylik beryapmizmi yoki ish
 * haqimi — chalkashib ketdim» deb ko'rsatgan: «… gacha» davrning faqat
 * OXIRINI aytadi, boshini esa odam o'zi topishi kerak edi.
 *
 * Sof fayl (UI import qilmaydi) — web va mobil ulashadi.
 */
export type PaydayReason =
  | { type: 'daily'; overdue: boolean }
  | {
      type: 'range';
      /** Ish haqi, kunlik stavka + ish haqi, yoki faqat kunlik stavka. */
      what: 'work' | 'dailyWork' | 'base';
      /** Boshi noma'lum bo'lsa `null` («25 sentabrgacha»). */
      from: string | null;
      to: string;
      /** Necha haftalik (faqat haftalik jadvalda, 1 dan ko'p bo'lsa). */
      weeks: number;
      overdue: boolean;
    }
  | {
      type: 'month';
      /** `salary*` — faqat eski oklad; kunlik stavka — `base*`. */
      what: 'salary' | 'salaryWork' | 'work' | 'baseMonth' | 'baseWorkMonth';
      /** `YYYY-MM` — birinchi va oxirgi oy (bitta bo'lsa teng). */
      fromMonth: string;
      toMonth: string;
      overdue: boolean;
    };

/** Kalendar kuniga kun qo'shadi — mintaqasiz (`Date.UTC`). */
const shift = (key: string, days: number) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10);
};

/** Bugun to'lanayotgan qismlar — har biri bitta sabab. */
export function paydayReasons(parts: PaydayPart[]): PaydayReason[] {
  return mergePayoutParts(parts)
    .filter((p) => p.due || p.overdue)
    .map((p): PaydayReason => {
      const overdue = !!p.overdue;
      if (p.rhythm === 'daily' || !p.periodEnd) return { type: 'daily', overdue };

      if (p.rhythm === 'monthly') {
        const toMonth = p.periodEnd.slice(0, 7);
        const first =
          overdue && p.sinceKnown !== false && p.firstMissedDay
            ? payoutPeriodEndDay('monthly', p.firstMissedDay)
            : null;
        return {
          type: 'month',
          what: p.merged
            ? p.wage === 'monthly'
              ? 'salaryWork'
              : 'baseWorkMonth'
            : p.kind === 'work'
              ? 'work'
              : p.wage === 'monthly'
                ? 'salary'
                : 'baseMonth',
          fromMonth: (first ?? p.periodEnd).slice(0, 7),
          toMonth,
          overdue,
        };
      }

      // Haftalik: davr — to'lov kunidan oldingi 7 kun. Kechikkan bo'lsa
      // boshi — birinchi o'tkazib yuborilgan to'lov kunining davri.
      const to = p.periodEnd;
      const missed = overdue ? (p.missedCount ?? 0) : 0;
      const known = !overdue || p.sinceKnown !== false;
      const firstEnd =
        overdue && known && p.firstMissedDay
          ? payoutPeriodEndDay('weekly', p.firstMissedDay)
          : to;
      return {
        type: 'range',
        what: p.merged ? 'dailyWork' : p.kind === 'base' ? 'base' : 'work',
        from: known ? shift(firstEnd ?? to, -6) : null,
        to,
        weeks: known ? missed + (p.due ? 1 : 0) || 1 : 1,
        overdue,
      };
    });
}

/**
 * Tepadagi javob: bugun ISH HAQI kunimi va OYLIK kunimi — alohida. Ikkala
 * savol bir jumlada aralashganda odam qaysi pul bugun berilishini
 * bilmasdi.
 */
export interface PaydayToday {
  work:
    | { kind: 'daily' }
    | { kind: 'today'; from: string; to: string; next: string | null; monthly: boolean }
    | { kind: 'notToday'; next: string | null };
  salary:
    | { kind: 'today'; month: string }
    | { kind: 'notToday'; next: string | null; month: string | null };
}

export function paydayToday(
  dayKey: string,
  workRhythm: 'daily' | 'weekly' | 'monthly',
  schedule: PayoutSchedule,
): PaydayToday {
  let work: PaydayToday['work'];
  if (workRhythm === 'daily') {
    work = { kind: 'daily' };
  } else if (isPayoutDue(workRhythm, dayKey, schedule)) {
    const to = payoutPeriodEndDay(workRhythm, dayKey) ?? dayKey;
    work = {
      kind: 'today',
      from: workRhythm === 'weekly' ? shift(to, -6) : `${to.slice(0, 7)}-01`,
      to,
      next: nextPayoutDay(workRhythm, shift(dayKey, 1), schedule),
      monthly: workRhythm === 'monthly',
    };
  } else {
    work = { kind: 'notToday', next: nextPayoutDay(workRhythm, dayKey, schedule) };
  }

  let salary: PaydayToday['salary'];
  if (isPayoutDue('monthly', dayKey, schedule)) {
    salary = {
      kind: 'today',
      month: (payoutPeriodEndDay('monthly', dayKey) ?? dayKey).slice(0, 7),
    };
  } else {
    const next = nextPayoutDay('monthly', dayKey, schedule);
    salary = {
      kind: 'notToday',
      next,
      month: next ? (payoutPeriodEndDay('monthly', next) ?? next).slice(0, 7) : null,
    };
  }
  return { work, salary };
}
