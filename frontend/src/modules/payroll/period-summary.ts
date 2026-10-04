/**
 * Davr xulosasi — «Xodim hisoblari» ro'yxati va xodim sahifasidagi
 * «Hammasi» jadvali uchun. Backend `account-statement.ts` →
 * `summarizePeriod` / `periodTotals` ning oynasi.
 *
 * Qoida BITTA: «Beriladi» — har doim BUGUNGI qoldiq; qolgan hamma raqam
 * TANLANGAN davrniki (oy yoki «Hammasi»). Ilgari ro'yxat ustunlari jimgina
 * «hamma vaqt» jamlanar, xodim sahifasi esa bitta oyni ko'rsatardi —
 * foydalanuvchi «bu qaysi davr?» deb so'ragan.
 *
 * UI import qilmaydi: mobil ham shu faylni o'qiydi.
 */

export const PERIOD_ALL = 'all';

export interface PeriodTotals {
  earned: number;
  salary: number;
  bonus: number;
  penalty: number;
  expenses: number;
  paid: number;
  cancelled: number;
  cancelledBonus: number;
  cancelledPenalty: number;
}

export interface PeriodSummary {
  opening: number;
  closing: number;
  totals: PeriodTotals;
}

export interface PeriodMonth extends PeriodSummary {
  month: string;
}

/** Ro'yxat sahifasining davr ma'lumoti. */
export interface AccountsPeriod {
  /** `YYYY-MM`, `all` yoki haftalik davr boshi `YYYY-MM-DD`. */
  month: string;
  firstMonth: string;
  currentMonth: string;
  /** Ko'rinayotgan davr (hafta yoki oy) — navigatsiya shu yerdan. */
  view?: import('./account-statement').StatementPeriodView;
}

/**
 * Ekrandagi ustunlar. Bekor qilingan mukofot/jarima o'z ustunidan
 * ayriladi — alohida «bekor qilindi» ustuni bo'lmasin. Shunda qator chapdan
 * o'ngga qo'shilganda AYNAN oxirgi ustun chiqadi:
 * `opening + earned + bonus − penalty + expenses − paid = closing`.
 */
export interface PeriodColumns {
  opening: number;
  /** Asosiy maosh + ish haqi. */
  earned: number;
  bonus: number;
  penalty: number;
  expenses: number;
  paid: number;
  closing: number;
}

export function periodColumns(p: PeriodSummary): PeriodColumns {
  const t = p.totals;
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    opening: p.opening,
    earned: round(t.salary + t.earned),
    bonus: round(t.bonus - (t.cancelledBonus ?? 0)),
    penalty: round(t.penalty - (t.cancelledPenalty ?? 0)),
    expenses: t.expenses,
    paid: t.paid,
    closing: p.closing,
  };
}

/** Bir nechta qatorning yig'indisi (kartalar va jadval jami). */
export function sumColumns(list: PeriodColumns[]): PeriodColumns {
  const zero: PeriodColumns = {
    opening: 0,
    earned: 0,
    bonus: 0,
    penalty: 0,
    expenses: 0,
    paid: 0,
    closing: 0,
  };
  return list.reduce(
    (acc, c) => {
      for (const k of Object.keys(acc) as (keyof PeriodColumns)[]) {
        acc[k] = Math.round((acc[k] + c[k]) * 100) / 100;
      }
      return acc;
    },
    zero,
  );
}
