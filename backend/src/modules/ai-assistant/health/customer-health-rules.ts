import { formatSom } from '../../../common/utils/money.util';
import {
  lastYearText,
  SEASON_UNKNOWN_TEXT,
  type Season,
} from '../analytics/seasonality';
import type { HealthFinding, HealthSeverity } from './business-health-rules';

/**
 * Mijozlar va xizmatlar — sof qoidalar.
 *
 * «Qaytmay qo'ygan mijoz» qotirilgan 60 kun bilan EMAS, mijozning O'Z
 * ritmi bilan: gilamni ko'pchilik yilda 1–2 marta yuvadi, ya'ni 60 kun
 * kelmaslik — normal. Har mijoz uchun buyurtmalar orasidagi odatiy oraliq
 * (mediana) olinadi va undan sezilarli o'tib ketgani «kechikkan» sanaladi.
 * Chatdagi `lapsed_customers` ham SHU funksiyadan — sahifa va AI bir xil
 * ro'yxat aytadi.
 */

const DAY = 86_400_000;
const TASHKENT_OFFSET_MS = 5 * 3_600_000;

/** Ritm uchun kamida shuncha yakunlangan buyurtma (2 ta oraliq). */
export const RHYTHM_MIN_ORDERS = 3;
/** Odatiy oraliqdan shuncha baravar o'tsa — «kechikdi». */
export const RHYTHM_OVERDUE_FACTOR = 1.5;
/** Juda tez-tez keladigan mijozda ham kamida shuncha kun kutiladi. */
export const RHYTHM_MIN_GAP_DAYS = 30;
/** Bundan uzoq kelmagan — allaqachon yo'qotilgan, ro'yxatni shovqin qiladi. */
export const RHYTHM_MAX_SILENCE_DAYS = 540;

export type CustomerHistory = {
  id: string;
  name: string;
  /** Yakunlangan buyurtmalar sanasi (ISO), istalgan tartibda. */
  orderDates: string[];
  /** Jami to'lagani (yakunlangan buyurtmalar). */
  spent: number;
};

export type LapsedCustomer = {
  id: string;
  name: string;
  orders: number;
  spent: number;
  /** Odatiy oraliq, kun. */
  typicalGapDays: number;
  /** Oxirgi buyurtmadan beri, kun. */
  silentDays: number;
};

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/**
 * O'z ritmidan kechikkan doimiy mijozlar (eng ko'p pul keltirgani tepada).
 * Bir kunda bir nechta buyurtma — bitta tashrif (oraliq 0 bo'lmasin).
 */
export function lapsedByRhythm(
  customers: CustomerHistory[],
  now: Date,
): LapsedCustomer[] {
  const out: LapsedCustomer[] = [];
  for (const c of customers) {
    const days = [
      // Toshkent biznes kuni (UTC+5) — kechqurungi buyurtma ertangi kunga o'tmasin.
      ...new Set(
        c.orderDates.map((d) =>
          new Date(Date.parse(d) + TASHKENT_OFFSET_MS)
            .toISOString()
            .slice(0, 10),
        ),
      ),
    ].sort();
    if (days.length < RHYTHM_MIN_ORDERS) continue;
    const gaps: number[] = [];
    for (let i = 1; i < days.length; i += 1) {
      gaps.push((Date.parse(days[i]) - Date.parse(days[i - 1])) / DAY);
    }
    const typical = Math.max(RHYTHM_MIN_GAP_DAYS, median(gaps));
    const silent = Math.floor(
      (now.getTime() - Date.parse(days[days.length - 1])) / DAY,
    );
    if (silent > RHYTHM_MAX_SILENCE_DAYS) continue;
    if (silent < typical * RHYTHM_OVERDUE_FACTOR) continue;
    out.push({
      id: c.id,
      name: c.name,
      orders: days.length,
      spent: c.spent,
      typicalGapDays: Math.round(typical),
      silentDays: silent,
    });
  }
  return out.sort((a, b) => b.spent - a.spent);
}

/**
 * «Mijozlar → Yo'qotilgan» bosqichi — `lapsedByRhythm` + 1,5 yildan ortiq
 * jim turgan doimiy mijoz (tahlil uchun «allaqachon yo'qotilgan», bosqichda
 * esa yo'qotilgan). Chip soni ham, ro'yxat ham SHU funksiyadan.
 */
export function lapsedForStage(
  customers: CustomerHistory[],
  now: Date,
): LapsedCustomer[] {
  const byRhythm = lapsedByRhythm(customers, now);
  const seen = new Set(byRhythm.map((c) => c.id));
  const out = [...byRhythm];
  for (const c of customers) {
    if (seen.has(c.id) || !c.orderDates.length) continue;
    const times = c.orderDates.map((d) => Date.parse(d)).sort((a, b) => a - b);
    const silent = Math.floor((now.getTime() - times[times.length - 1]) / DAY);
    if (silent <= RHYTHM_MAX_SILENCE_DAYS) continue;
    const gaps = times.slice(1).map((t, i) => (t - times[i]) / DAY);
    out.push({
      id: c.id,
      name: c.name,
      orders: times.length,
      spent: c.spent,
      typicalGapDays: Math.round(
        Math.max(RHYTHM_MIN_GAP_DAYS, gaps.length ? median(gaps) : 0),
      ),
      silentDays: silent,
    });
  }
  return out.sort((a, b) => b.spent - a.spent);
}

/** «har 4 oyda», «har 3 haftada», «har 45 kunda». */
export function rhythmText(days: number): string {
  if (days >= 60) return `har ${Math.round(days / 30)} oyda`;
  if (days >= 14) return `har ${Math.round(days / 7)} haftada`;
  return `har ${days} kunda`;
}

/** «7 oy», «5 hafta», «20 kun». */
export function agoText(days: number): string {
  if (days >= 60) return `${Math.round(days / 30)} oy`;
  if (days >= 14) return `${Math.round(days / 7)} hafta`;
  return `${days} kun`;
}

const SHOWN = 4;

/** Doimiy mijozlarning shu ulushi kechiksa — jiddiy. */
export const LAPSED_CRIT_SHARE = 0.2;

export function judgeLapsedCustomers(
  lapsed: LapsedCustomer[],
  /** Ritmi aniqlangan (≥ 3 buyurtmali) doimiy mijozlar soni. */
  regulars: number,
): HealthFinding | null {
  if (lapsed.length === 0) return null;
  const lost = lapsed.reduce((s, c) => s + c.spent, 0);
  const severity: HealthSeverity =
    regulars >= 10 && lapsed.length >= regulars * LAPSED_CRIT_SHARE
      ? 'critical'
      : lapsed.length >= 3
        ? 'warning'
        : 'info';
  return {
    id: 'lapsed_customers',
    area: 'customers',
    severity,
    title:
      lapsed.length === 1
        ? `Doimiy mijoz ${lapsed[0].name} odatdagi vaqtida qaytmadi`
        : `${lapsed.length} ta doimiy mijoz odatdagi vaqtida qaytmadi`,
    facts: [
      ...lapsed
        .slice(0, SHOWN)
        .map(
          (c) =>
            `${c.name} — odatda ${rhythmText(c.typicalGapDays)} kelardi, oxirgi buyurtma ${agoText(c.silentDays)} oldin; jami ${formatSom(c.spent)}`,
        ),
      lapsed.length > SHOWN ? `… va yana ${lapsed.length - SHOWN} kishi` : '',
      regulars > 0
        ? `Doimiy mijozlar (3+ buyurtma): ${regulars} ta, shundan ${lapsed.length} tasi kechikkan; ular jami ${formatSom(lost)} to‘lagan`
        : '',
    ].filter(Boolean),
    action:
      'Ularga qo‘ng‘iroq qiling yoki botda eslatma yuboring — AI’dan «shu mijozlarga qo‘ng‘iroq rejalashtir» deb so‘rasangiz, ro‘yxat tayyorlanadi.',
    href: '/customers',
  };
}

// ─── Xizmatlar ─────────────────────────────────────────────────────────────

export type ServiceTrendRow = {
  name: string;
  /** Buyumlar soni: oxirgi 30 kun va undan oldingi 30 kun. */
  cur: number;
  prev: number;
  /** O'tgan yilning o'sha davrlari (mavsum). */
  season: Season;
};

/** Oldingi davrda kamida shuncha buyum — kichik xizmat shovqin qilmasin. */
export const SERVICE_MIN_BASE = 8;
export const SERVICE_DROP = { warn: 40, crit: 60 };

/**
 * Qaysi XIZMAT kamaydi. Umumiy savdo o'zgarmagan paytda ham bitta xizmat
 * (masalan, divan yuvish) yo'qolib borishi mumkin — u umumiy raqamda
 * ko'rinmaydi. Mavsum hisobga olinadi: ko'rpa qishda kamayadi.
 */
export function judgeServiceTrends(
  rows: ServiceTrendRow[],
): HealthFinding | null {
  const dropped = rows
    .filter((r) => r.prev >= SERVICE_MIN_BASE)
    .map((r) => {
      const raw = Math.round(((r.cur - r.prev) / r.prev) * 100);
      const eff = r.season.known ? r.season.adjustedPct : raw;
      return { ...r, raw, eff };
    })
    .filter((r) => r.eff <= -SERVICE_DROP.warn)
    .sort((a, b) => a.eff - b.eff);
  if (dropped.length === 0) return null;

  const top = dropped[0];
  const severity: HealthSeverity = dropped.some(
    (r) => r.season.known && r.eff <= -SERVICE_DROP.crit,
  )
    ? 'critical'
    : 'warning';
  return {
    id: 'service_trends',
    area: 'sales',
    severity,
    title:
      dropped.length === 1
        ? `«${top.name}» buyurtmalari ${Math.abs(top.raw)}% kamaydi`
        : `${dropped.length} ta xizmat bo‘yicha buyurtmalar keskin kamaydi`,
    facts: dropped.slice(0, 3).map((r) => {
      const base = `«${r.name}» — oxirgi 30 kunda ${r.cur} ta buyum, undan oldin ${r.prev} ta`;
      const note = r.season.known
        ? lastYearText(r.season)
        : SEASON_UNKNOWN_TEXT;
      return `${base}. ${note}`;
    }),
    action:
      'Sababini aniqlang: narx o‘zgardimi, sifat bo‘yicha shikoyat bormi yoki raqobatchi chiqdimi — «Xizmatlar hisoboti»da ko‘ring va shu xizmatni oldin buyurtma qilgan mijozlarga taklif yuboring.',
    href: '/reports/services',
  };
}
