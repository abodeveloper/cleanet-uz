/**
 * Xodim hisobi — OYLIK KO'CHIRMA (web va mobil ulashadi).
 *
 * Backend `account-statement.ts` ning oynasi: bank ko'chirmasi modeli —
 * tepada bitta raqam, ostida oy bo'yicha kunma-kun «+» va «−» qatorlar.
 * Ekranda faqat BESH so'z bor: Ish, Mukofot, Jarima, Xarajat qaytariladi,
 * Berildi. «Avans», «Hisob-kitob», «Mukofot berildi», «Ish haqi yopildi»
 * kabi buxgalteriya turlari ko'rinmaydi — kassir uchun ularning hammasi
 * bitta harakat: pulni qo'lga berdi.
 */

export type StatementRowKind =
  | 'work'
  | 'salary'
  | 'adjustment'
  | 'bonus'
  | 'penalty'
  | 'expense'
  | 'payout';

export interface StatementRow {
  kind: StatementRowKind;
  day: string;
  amount: number;
  id?: string;
  note?: string | null;
  /** Mukofot: yozilishi bilan naqd berilgan (qoldiqqa ta'siri 0). */
  paidOut?: boolean;
  penaltyType?: string | null;
  /** Berildi: advance | settlement | reimbursement (tahrir uchun). */
  paymentType?: string;
  by?: string | null;
  /** Xarajat: turkum va hali qaytarilmagan qismi. */
  category?: string;
  remainingDue?: number;
  /** Ish: kunlik tarif va bajarilgan ish. */
  variable?: number;
  dailyBase?: number;
  dailyRate?: number;
  sqm?: number;
  kg?: number;
  piece?: number;
  orders?: number;
  pickups?: number;
  deliveries?: number;
  /** Oylik oklad bo'lagi. */
  from?: string;
  to?: string;
  days?: number;
  rate?: number;
  /** Tuzatish: muhrlangan varaqa yoki boshqa hisob. */
  reason?: 'sealed' | 'other';
}

export interface StatementDay {
  day: string;
  rows: StatementRow[];
  closing: number;
}

export interface AccountStatement {
  workerId: string;
  workerName: string;
  role: string;
  balance: number;
  reimbursable: number;
  firstMonth: string;
  currentMonth: string;
  month: string;
  opening: number;
  closing: number;
  totals: {
    earned: number;
    bonus: number;
    penalty: number;
    expenses: number;
    paid: number;
  };
  days: StatementDay[];
}

/** Qatorning qoldiqqa ta'siri — backend `statementEffect` bilan bir xil. */
export function statementEffect(row: StatementRow): number {
  switch (row.kind) {
    case 'penalty':
    case 'payout':
      return -row.amount;
    case 'bonus':
      return row.paidOut ? 0 : row.amount;
    default:
      return row.amount;
  }
}

export type StatementFilter = 'all' | 'work' | 'bonus' | 'penalty' | 'expense' | 'payout';

export const STATEMENT_FILTERS: StatementFilter[] = [
  'all',
  'work',
  'bonus',
  'penalty',
  'expense',
  'payout',
];

/** Filtr qaysi qatorlarni ko'rsatadi. Oklad va tuzatish — «Ish» ichida. */
export function matchesStatementFilter(row: StatementRow, f: StatementFilter) {
  if (f === 'all') return true;
  if (f === 'work') {
    return row.kind === 'work' || row.kind === 'salary' || row.kind === 'adjustment';
  }
  // Naqd berilgan mukofot «Berildi» da ham ko'rinadi — pul kassadan chiqqan.
  if (f === 'payout') return row.kind === 'payout' || (row.kind === 'bonus' && !!row.paidOut);
  return row.kind === f;
}

/** Filtrlangan kunlar; bo'sh kunlar tushib qoladi. */
export function filterStatementDays(
  days: StatementDay[],
  f: StatementFilter,
): StatementDay[] {
  if (f === 'all') return days;
  return days
    .map((d) => ({ ...d, rows: d.rows.filter((r) => matchesStatementFilter(r, f)) }))
    .filter((d) => d.rows.length > 0);
}

/** `YYYY-MM` ± n oy. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const idx = y! * 12 + (m! - 1) + delta;
  const ny = Math.floor(idx / 12);
  const nm = (idx % 12) + 1;
  return `${ny}-${String(nm).padStart(2, '0')}`;
}

export type WorkUnit = 'sqm' | 'kg' | 'piece' | 'orders' | 'pickups' | 'deliveries';

/** Ish qatorining nol bo'lmagan o'lchovlari, tartib bilan. */
export function workRowUnits(row: StatementRow): { key: WorkUnit; value: number }[] {
  const keys: WorkUnit[] = ['sqm', 'kg', 'piece', 'orders', 'pickups', 'deliveries'];
  return keys
    .map((key) => ({ key, value: Number(row[key] ?? 0) }))
    .filter((u) => u.value > 0.009);
}

/**
 * Kun oralig'i matni: «17–21 sentabr», «28 avgust – 3 sentabr»,
 * «21 sentabr». Yil faqat ikki chekka turli yilda bo'lsa yoziladi —
 * kvitansiyada yil deyarli har doim joriy yil va faqat shovqin.
 * `months` — lokal oy nomlari (`date.months`), ingliz tilida oy oldin.
 */
export function formatDayKeyRange(
  from: string,
  to: string,
  months: readonly string[],
  monthFirst = false,
): string {
  const parse = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    return { y: y!, m: m! - 1, d: d! };
  };
  const a = parse(from);
  const b = parse(to);
  const day = (p: { m: number; d: number }, withYear: number | null) => {
    const base = monthFirst ? `${months[p.m]} ${p.d}` : `${p.d} ${months[p.m]}`;
    return withYear === null ? base : monthFirst ? `${base}, ${withYear}` : `${base} ${withYear}`;
  };
  if (from === to) return day(a, null);
  if (a.y !== b.y) return `${day(a, a.y)} – ${day(b, b.y)}`;
  if (a.m === b.m) {
    return monthFirst
      ? `${months[a.m]} ${a.d}–${b.d}`
      : `${a.d}–${b.d} ${months[a.m]}`;
  }
  return `${day(a, null)} – ${day(b, null)}`;
}
