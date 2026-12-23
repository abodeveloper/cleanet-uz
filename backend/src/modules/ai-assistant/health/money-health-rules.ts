import { PayoutRhythm } from '../../../common/enums';
import { formatSom } from '../../../common/utils/money.util';
import type { ThresholdPair } from '../../../common/settings/health-rules';
import type { HealthFinding, HealthSeverity } from './business-health-rules';
import {
  lastYearText,
  SEASON_UNKNOWN_TEXT,
  type Season,
} from '../analytics/seasonality';

/**
 * Pul tahlili — ish haqi, chiqim va sof natija. Sof qoidalar (SQL yo'q).
 *
 * Nega alohida fayl: bu tekshiruvlar qotirilgan «30 kun» bilan EMAS,
 * korxonaning MAOSH RITMI bilan ishlaydi (`payroll_settings.
 * workPayoutRhythm`). Haftalik to'laydigan rahbar haftalarda o'ylaydi —
 * tahlil ham maosh haftasi (dushanba–yakshanba) chegarasida solishtiradi.
 *
 * Bitta hafta EMAS, 4 hafta: ijara, soliq, elektr oyda bir to'lanadi va
 * bitta haftalik solishtirish o'sha haftada yolg'on «chiqim oshdi» berardi.
 *
 * Ish haqi xarajati — HISOBLANGAN maosh (`earned`, ish qilingan kunga),
 * muhrlangan `SALARY` chiqimi emas: u davr yopilganda bir yo'la yoziladi
 * va maosh muhrlangan hafta «foyda keskin tushdi» bo'lib ko'rinardi.
 */

const MONTHS_UZ = [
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
];

function shift(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

/** ISO hafta kuni: dushanba 1 … yakshanba 7. */
function isoWeekday(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 ? 7 : w;
}

/** «29-sentabr». */
export function dayShortUz(day: string): string {
  const [, m, d] = day.split('-').map(Number);
  return `${d}-${MONTHS_UZ[m - 1]}`;
}

export type MoneyWindow = {
  from: string;
  to: string;
  /** Ekrandagi nomi: «oxirgi 4 hafta (29-sentabr – 26-oktabr)». */
  label: string;
  /** Sarlavha uchun qisqasi (sanasiz): «oxirgi 4 hafta», «sentabr oyi». */
  short: string;
};

export type MoneyWindows = {
  unit: 'week' | 'month';
  current: MoneyWindow;
  /** Solishtiriladigan oldingi davr(lar). */
  previous: MoneyWindow;
  /** `previous` necha joriy davrga teng (oylikda 3 oy → 3). */
  previousSpan: number;
};

const WEEKS = 4;
const MONTHS_BACK = 3;

/**
 * Korxona ritmidagi solishtirish oynalari, faqat TUGAGAN kunlardan.
 * - haftalik / kunlik: oxirgi 4 to'liq maosh haftasi ↔ undan oldingi 4;
 * - oylik: o'tgan to'liq oy ↔ undan oldingi 3 oyning o'rtachasi.
 * Kunlik to'lovda «davr» tushunchasi yo'q — haftalarda o'ylanadi.
 */
export function moneyWindows(
  rhythm: PayoutRhythm | string | null | undefined,
  today: string,
): MoneyWindows {
  const monthly =
    rhythm === PayoutRhythm.MONTHLY || rhythm === PayoutRhythm.SEMI_MONTHLY;
  if (!monthly) {
    // Bugun tugamagan — oxirgi TUGAGAN yakshanba.
    const end = shift(today, -isoWeekday(today));
    const from = shift(end, -(WEEKS * 7 - 1));
    const prevTo = shift(from, -1);
    const prevFrom = shift(prevTo, -(WEEKS * 7 - 1));
    return {
      unit: 'week',
      current: {
        from,
        to: end,
        label: `oxirgi ${WEEKS} hafta (${dayShortUz(from)} – ${dayShortUz(end)})`,
        short: `oxirgi ${WEEKS} hafta`,
      },
      previous: {
        from: prevFrom,
        to: prevTo,
        label: `undan oldingi ${WEEKS} hafta`,
        short: `undan oldingi ${WEEKS} hafta`,
      },
      previousSpan: 1,
    };
  }
  const [y, m] = today.split('-').map(Number);
  const firstOfThis = `${y}-${String(m).padStart(2, '0')}-01`;
  const to = shift(firstOfThis, -1);
  const from = `${to.slice(0, 8)}01`;
  const [py, pm] = from.split('-').map(Number);
  const prevFrom = new Date(Date.UTC(py, pm - 1 - MONTHS_BACK, 1))
    .toISOString()
    .slice(0, 10);
  const prevTo = shift(from, -1);
  return {
    unit: 'month',
    current: {
      from,
      to,
      label: `${MONTHS_UZ[pm - 1]} oyi`,
      short: `${MONTHS_UZ[pm - 1]} oyi`,
    },
    previous: {
      from: prevFrom,
      to: prevTo,
      label: `oldingi ${MONTHS_BACK} oyda o‘rtacha`,
      short: `oldingi ${MONTHS_BACK} oyda o‘rtacha`,
    },
    previousSpan: MONTHS_BACK,
  };
}

export type MoneyPeriod = {
  revenue: number;
  /** Hisoblangan ish haqi (`earned`). */
  labor: number;
  /** Tasdiqlangan chiqimlar, `SALARY` dan tashqari. */
  expenses: number;
  /** Kassa kamomadi (sof). */
  cashShortage: number;
  /** Chiqim turlari bo'yicha (`SALARY` siz). */
  byCategory: Record<string, number>;
};

/** Oldingi davr(lar)ni joriy davr hajmiga keltiradi (3 oy → 1 oy). */
export function perPeriod(p: MoneyPeriod, span: number): MoneyPeriod {
  if (span <= 1) return p;
  const byCategory: Record<string, number> = {};
  for (const [k, v] of Object.entries(p.byCategory)) byCategory[k] = v / span;
  return {
    revenue: p.revenue / span,
    labor: p.labor / span,
    expenses: p.expenses / span,
    cashShortage: p.cashShortage / span,
    byCategory,
  };
}

export function netResult(p: MoneyPeriod): number {
  return p.revenue - p.labor - p.expenses - p.cashShortage;
}

const pct1 = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
const num = (v: number) => String(v).replace('.', ',');
const change = (cur: number, base: number) =>
  base > 0 ? Math.round(((cur - base) / base) * 100) : null;

/** Ish haqi ulushi necha PUNKT oshsa — e'tibor / jiddiy. */
export const LABOR_SHARE_RISE = { warn: 5, crit: 10 };
/** Chiqim o'sishi (%) va u tushumdan qanchaga tez bo'lishi kerak (punkt). */
export const EXPENSE_GROWTH = { warn: 30, crit: 60, fasterThanRevenue: 20 };
/** Chiqim o'sishi tushumning kamida shuncha foizi bo'lsin (mayda summa emas). */
export const EXPENSE_MIN_SHARE_OF_REVENUE = 3;
/** Sof natija pasayishi (%). */
export const PROFIT_DROP = { warn: 20, crit: 40 };

/** Dalilda sanaladigan odamlar soni — qolgani «… va yana N kishi». */
const SHOWN_PEOPLE = 4;

// ─── Kechikkan maosh ───────────────────────────────────────────────────────

export type PayrollOverdueRow = {
  name: string;
  payable: number;
  /** Eng birinchi o'tkazib yuborilgan to'lov kuni. */
  missedDay: string | null;
  /** Nechta to'lov kuni o'tkazib yuborilgan. */
  missedCount: number;
};

/**
 * To'lov KUNIDA berilmagan maosh — «Maosh berish» sahifasidagi
 * «kechikkan» bilan AYNAN bir manba (`PayrollService.getPayday`).
 */
export function judgePayrollOverdue(
  rows: PayrollOverdueRow[],
  today: string,
): HealthFinding | null {
  const late = rows.filter((r) => r.payable > 0.009);
  if (late.length === 0) return null;
  const total = late.reduce((s, r) => s + r.payable, 0);
  const daysLate = (r: PayrollOverdueRow) =>
    r.missedDay
      ? Math.round(
          (Date.parse(`${today}T00:00:00Z`) -
            Date.parse(`${r.missedDay}T00:00:00Z`)) /
            86_400_000,
        )
      : 0;
  const critical = late.some((r) => r.missedCount >= 2 || daysLate(r) >= 7);
  const sorted = [...late].sort((a, b) => daysLate(b) - daysLate(a));
  return {
    id: 'payroll_overdue',
    area: 'money',
    severity: critical ? 'critical' : 'warning',
    title:
      late.length === 1
        ? `${late[0].name}ga maosh to‘lov kunida berilmagan — ${formatSom(total)}`
        : `${late.length} ta xodimga maosh to‘lov kunida berilmagan — jami ${formatSom(total)}`,
    // Bitta xodimda ism va summa SARLAVHADA — dalil faqat «qachondan».
    facts: [
      ...sorted.slice(0, SHOWN_PEOPLE).map((r) => {
        if (late.length === 1) {
          if (!r.missedDay) return 'To‘lov kuni o‘tgan';
          return r.missedCount >= 2
            ? `${dayShortUz(r.missedDay)}dan beri ${r.missedCount} ta to‘lov kunida olmagan`
            : `To‘lov kuni ${dayShortUz(r.missedDay)} edi — ${daysLate(r)} kun o‘tdi`;
        }
        const sum = `${r.name} — ${formatSom(r.payable)}`;
        if (!r.missedDay) return `${sum}, to‘lov kuni o‘tgan`;
        // Bir nechta o'tkazilgan kun — BITTA gap: qachondan va nechta.
        return r.missedCount >= 2
          ? `${sum}, ${dayShortUz(r.missedDay)}dan beri ${r.missedCount} ta to‘lov kunida olmagan`
          : `${sum}, to‘lov kuni ${dayShortUz(r.missedDay)} edi`;
      }),
      late.length > SHOWN_PEOPLE
        ? `… va yana ${late.length - SHOWN_PEOPLE} kishi`
        : '',
    ].filter(Boolean),
    action:
      '«Maosh berish» sahifasida to‘lang yoki xodim bilan yangi kunni kelishing — kechikkan maosh xodimni ketishga undaydi.',
    href: '/payroll/payday',
  };
}

// ─── Ish haqi ulushi ───────────────────────────────────────────────────────

/**
 * Ish haqi tushumning qancha qismini yeyapti. Faqat O'SISH hukm qilinadi
 * (o'z korxonasining odatiy ulushi bilan) — sexlar turlicha ishlaydi,
 * yagona «to'g'ri foiz» yo'q. Sababi ham aytiladi: tushum tushdimi yoki
 * ish haqi o'sdimi.
 */
export function judgeLaborShare(
  cur: MoneyPeriod,
  base: MoneyPeriod,
  w: MoneyWindows,
  t: ThresholdPair = LABOR_SHARE_RISE,
): HealthFinding | null {
  if (cur.revenue <= 0 || base.revenue <= 0 || base.labor <= 0) return null;
  const now = pct1(cur.labor, cur.revenue);
  const before = pct1(base.labor, base.revenue);
  const rise = Math.round((now - before) * 10) / 10;
  if (rise < t.warn) return null;
  const revCh = change(cur.revenue, base.revenue) ?? 0;
  const labCh = change(cur.labor, base.labor) ?? 0;
  const reason =
    revCh <= -10 && labCh > -5
      ? `Sabab: tushum ${Math.abs(revCh)}% kamaydi, ish haqi esa ${labCh >= 5 ? `${labCh}% oshdi` : 'deyarli o‘zgarmadi'}`
      : labCh >= 10
        ? `Sabab: ish haqi ${labCh}% oshdi, tushum ${revCh >= 0 ? `${revCh}% o‘sdi` : `${Math.abs(revCh)}% kamaydi`}`
        : '';
  return {
    id: 'labor_share',
    area: 'money',
    severity: rise >= t.crit ? 'critical' : 'warning',
    title: `Ish haqi tushumning ${num(now)}%iga chiqdi — odatda ${num(before)}% edi`,
    facts: [
      `${capital(w.current.label)}: tushum ${formatSom(cur.revenue)}, xodimlarga hisoblangan ish haqi ${formatSom(cur.labor)}`,
      `${capital(w.previous.label)}: tushum ${formatSom(base.revenue)}, ish haqi ${formatSom(base.labor)}`,
      reason,
    ].filter(Boolean),
    action:
      revCh <= -10
        ? 'Ish kamaygan, xodimlar soni va kunlik stavkalar esa o‘sha — jadval va tariflarni ish hajmiga moslang.'
        : 'Qaysi xodimlarda haq oshganini «Ish haqi» sahifasida ko‘ring: tarif o‘zgarganmi, bonus ko‘paygandmi.',
    href: '/payroll',
  };
}

// ─── Chiqim o'sishi ────────────────────────────────────────────────────────

export function judgeExpenseGrowth(
  cur: MoneyPeriod,
  base: MoneyPeriod,
  w: MoneyWindows,
  categoryLabel: (c: string) => string,
  t: ThresholdPair = EXPENSE_GROWTH,
): HealthFinding | null {
  if (base.expenses <= 0 || cur.revenue <= 0) return null;
  const growth = change(cur.expenses, base.expenses) ?? 0;
  const revGrowth = change(cur.revenue, base.revenue) ?? 0;
  const delta = cur.expenses - base.expenses;
  if (growth < t.warn) return null;
  if (growth - revGrowth < EXPENSE_GROWTH.fasterThanRevenue) return null;
  if (pct1(delta, cur.revenue) < EXPENSE_MIN_SHARE_OF_REVENUE) return null;

  const cats = new Set([
    ...Object.keys(cur.byCategory),
    ...Object.keys(base.byCategory),
  ]);
  const grew = [...cats]
    .map((c) => ({
      c,
      from: base.byCategory[c] ?? 0,
      to: cur.byCategory[c] ?? 0,
    }))
    .map((x) => ({ ...x, d: x.to - x.from }))
    .filter((x) => x.d > 0)
    .sort((a, b) => b.d - a.d)
    .slice(0, 3);

  return {
    id: 'expense_growth',
    area: 'money',
    severity: growth >= t.crit ? 'critical' : 'warning',
    // Kartadagi «Chiqim» ish haqini ham qo'shadi — bu yerda aytilmasa ikki xil son.
    title: `Ish haqidan boshqa chiqimlar ${growth}% oshdi — tushum esa ${Math.abs(revGrowth) < 5 ? 'deyarli o‘zgarmadi' : revGrowth > 0 ? `${revGrowth}% o‘sdi` : `${Math.abs(revGrowth)}% kamaydi`}`,
    facts: [
      `${capital(w.current.label)}: ${formatSom(cur.expenses)}, ${w.previous.label}: ${formatSom(base.expenses)}`,
      ...grew.map(
        (x) =>
          `${categoryLabel(x.c)}: ${formatSom(x.from)} → ${formatSom(x.to)}`,
      ),
    ],
    action:
      'Eng ko‘p oshgan chiqim turini «Chiqimlar»da oching: narx oshganmi, ortiqcha xarid yoki noto‘g‘ri yozuvmi — aniqlang.',
    href: '/finance/expenses',
  };
}

// ─── Sof natija ────────────────────────────────────────────────────────────

/**
 * Tushum − hisoblangan ish haqi − chiqimlar − kassa kamomadi. Pasayish
 * bo'lsa ENG KATTA sababi aytiladi (alohida topilmalarni bog'laydi:
 * «tushum tushdi» va «foyda tushdi» bir hodisa).
 */
export function judgeNetResult(
  cur: MoneyPeriod,
  base: MoneyPeriod,
  w: MoneyWindows,
  /** TUSHUM mavsumi (o'tgan yil shu davrlar) — `undefined` = tekshirilmadi. */
  s?: Season,
  t: ThresholdPair = PROFIT_DROP,
): HealthFinding | null {
  if (cur.revenue <= 0 && base.revenue <= 0) return null;
  const now = netResult(cur);
  const before = netResult(base);
  const loss = now < 0;
  const drop = before > 0 ? Math.round(((before - now) / before) * 100) : null;
  if (!loss && (drop == null || drop < t.warn)) return null;

  // Har tarkibning natijaga ta'siri (manfiy — natijani kamaytirdi).
  const effects = [
    { key: 'revenue', v: cur.revenue - base.revenue },
    { key: 'labor', v: -(cur.labor - base.labor) },
    { key: 'expenses', v: -(cur.expenses - base.expenses) },
    { key: 'cash', v: -(cur.cashShortage - base.cashShortage) },
  ].sort((a, b) => a.v - b.v);
  const worst = effects[0];
  const cause =
    worst.v >= 0
      ? ''
      : worst.key === 'revenue'
        ? `Asosiy sabab: tushum ${formatSom(-worst.v)}ga kamaydi`
        : worst.key === 'labor'
          ? `Asosiy sabab: ish haqi ${formatSom(-worst.v)}ga oshdi`
          : worst.key === 'expenses'
            ? `Asosiy sabab: chiqimlar ${formatSom(-worst.v)}ga oshdi`
            : `Asosiy sabab: kassa kamomadi ${formatSom(-worst.v)}ga oshdi`;

  // Pasayish TUSHUMDAN bo'lsa mavsumni hisobga olamiz: qishda natija
  // tushishi har yili bo'ladi. Zarar esa har doim jiddiy — u pul.
  let severity: HealthSeverity =
    loss || (drop ?? 0) >= t.crit ? 'critical' : 'warning';
  let seasonFact = '';
  if (worst.key === 'revenue' && s) {
    if (s.known) {
      seasonFact = lastYearText(s);
      if (!loss && s.adjustedPct > -t.warn) {
        severity = 'info';
        seasonFact += ' — pasayish mavsumiy';
      }
    } else {
      seasonFact = SEASON_UNKNOWN_TEXT;
      if (!loss) severity = 'warning';
    }
  }
  return {
    id: 'net_result',
    area: 'money',
    severity,
    title: loss
      ? `Berilmagan maosh ham qo‘shilsa, ${w.current.short} zarar bilan yakunlandi — ${formatSom(-now)} zarar`
      : // «Foyda» to'langan pul bo'yicha, bu — berilmagan maosh bilan.
        `Berilmagan maosh ham qo‘shilsa, foyda ${drop}% kamaydi — ${formatSom(now)}, oldin ${formatSom(before)}`,
    facts: [
      // Davr va «hisoblangan» so'zi formulaning O'ZIDA: alohida izoh
      // qatori («Ish haqi — hisoblangani») hech narsani isbotlamasdi.
      `${capital(w.current.label)}: tushum ${formatSom(cur.revenue)} − hisoblangan ish haqi ${formatSom(cur.labor)} − chiqimlar ${formatSom(cur.expenses)}${cur.cashShortage > 0 ? ` − kassa kamomadi ${formatSom(cur.cashShortage)}` : ''} = ${now < 0 ? `${formatSom(-now)} zarar` : formatSom(now)}`,
      // Oldingi davr summasi sarlavhada («oldin …») — bu yerda takrorlanmaydi.
      loss ? `${capital(w.previous.label)}: ${formatSom(before)}` : '',
      cause,
      seasonFact,
    ].filter(Boolean),
    action:
      worst.key === 'revenue'
        ? 'Tushum nega kamayganini «Foyda va zarar» va «Murojaatlar bo‘yicha» hisobotidan aniqlang: buyurtma kamaydimi yoki chek.'
        : 'Eng ko‘p o‘sgan xarajatni «Foyda va zarar» sahifasida ko‘ring va kamaytirish mumkinmi — tekshiring.',
    href: '/reports/finance',
  };
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
