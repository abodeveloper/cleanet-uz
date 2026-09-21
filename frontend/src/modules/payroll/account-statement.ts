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
  | 'payout'
  /** Mukofot/jarima bekor qilindi (storno) — bekor qilingan kunda. */
  | 'cancellation';

/**
 * Mukofot/jarimani qanday olib tashlash mumkin — SERVER hal qiladi
 * (backend `adjustment-removal.ts`): muhrlanmagan oydagi qo'lda yozuv —
 * `delete`, muhrlangan oy yoki tizim yozgani — `cancel`, bekor qilingani —
 * `none`. Ekran shartni o'zi hisoblamaydi.
 */
export type AdjustmentRemoval = 'delete' | 'cancel' | 'none';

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
  /** Ish qatori: qaysi buyurtmalardan va har biridan qancha. */
  orderRefs?: { id: string; number: number; amount: number }[];
  /** Oylik oklad bo'lagi. */
  from?: string;
  to?: string;
  days?: number;
  rate?: number;
  /** Tuzatish: 'sealed' | 'other'; bekor qilishda — odam yozgan sabab. */
  reason?: string | null;
  /** Mukofot/jarima: qaysi amal ruxsat etilgan. */
  removal?: AdjustmentRemoval;
  /** Asl mukofot/jarima bekor qilingan bo'lsa — qachon. */
  cancelledAt?: string | null;
  /** Bekor qilish qatori: nimaniki. */
  of?: 'bonus' | 'penalty';
}

export interface StatementDay {
  day: string;
  rows: StatementRow[];
  closing: number;
}

/** Yakunlanmagan buyurtmadagi ish — qoldiqqa kirmaydi (taxminiy). */
export type PendingWorkPart = 'work' | 'pickup' | 'delivery' | 'operator';

export interface PendingWorkOrder {
  orderId: string;
  orderNumber: number;
  status: string;
  amount: number;
  parts: PendingWorkPart[];
  sqm: number;
  kg: number;
  piece: number;
}

export interface AccountStatement {
  /**
   * QILINGAN, lekin buyurtmasi hali yopilmagan ish. Faqat joriy oyda keladi.
   * Qoldiqqa KIRMAYDI: haq buyurtma yopilgan kuni aniq summa bilan tushadi.
   */
  pendingWork?: { total: number; orders: PendingWorkOrder[] } | null;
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
    /** Bekor qilishlarning qoldiqqa ta'siri (belgili). */
    cancelled: number;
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
    case 'cancellation':
      return row.of === 'penalty' ? row.amount : -row.amount;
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
  // Bekor qilish o'z turining filtrida — jarimani izlagan odam uning
  // bekor qilinganini ham ko'rsin.
  if (row.kind === 'cancellation') return row.of === f;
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
