/**
 * Xodim hisobining KVITANSIYASI — «bu odamga qancha beraman va bu pul
 * qayerdan chiqdi?» degan savolning yagona javobi (web va mobil ulashadi).
 *
 * Nega kvitansiya: ilgari ekranda beshta karta turardi — «Hisoblangan»,
 * «To'planmoqda», «Qoplab beriladigan», «Berilgan», «Korxona qarzdor».
 * «Hisoblangan» va «To'planmoqda» ajratmasi (muhrlangan oy ↔ hali
 * muhrlanmagan oy) buxgalteriya ichki ishi: foydalanuvchi uni tushunmasdi
 * va «Hisoblangan: −10 000» kabi manfiy raqam «xodim hech narsa ishlab
 * topmagan» degan yolg'on taassurot berardi (aslida bu faqat jarima edi).
 * Kvitansiyada har qator o'z nomi bilan: ishlab topdi, mukofot, jarima,
 * o'zi to'lagan xarajat, berildi — va pastda BITTA natija.
 *
 * Nol qatorlar chiqmaydi (ishlab topgani bundan mustasno): jarimasi yo'q
 * odamda «Jarima: 0» qatori faqat shovqin.
 */

export type ReceiptLineKey =
  | 'earned'
  | 'bonus'
  | 'penalty'
  | 'pocketExpenses'
  | 'paid';

export interface ReceiptLine {
  key: ReceiptLineKey;
  /** Qoldiqqa ta'siri: + qo'shiladi, − ayiriladi. */
  sign: 1 | -1;
  amount: number;
}

export type ReceiptOutcome = 'company_owes' | 'worker_owes' | 'settled';

export interface AccountReceipt {
  lines: ReceiptLine[];
  balance: number;
  outcome: ReceiptOutcome;
}

interface ReceiptInput {
  earned: string | number;
  bonusTotal: string | number;
  penaltyTotal: string | number;
  /** Xodim o'z cho'ntagidan to'lagan xarajatlar jami. */
  pocketExpensesTotal?: string | number | null;
  paid: string | number;
  balance: string | number;
}

const EPS = 0.009;

export function buildAccountReceipt(input: ReceiptInput): AccountReceipt {
  const n = (v: string | number | null | undefined) => Number(v ?? 0) || 0;
  const all: ReceiptLine[] = [
    { key: 'earned', sign: 1, amount: n(input.earned) },
    { key: 'bonus', sign: 1, amount: n(input.bonusTotal) },
    { key: 'penalty', sign: -1, amount: n(input.penaltyTotal) },
    { key: 'pocketExpenses', sign: 1, amount: n(input.pocketExpensesTotal) },
    { key: 'paid', sign: -1, amount: n(input.paid) },
  ];
  const lines = all.filter((l) => l.key === 'earned' || l.amount > EPS);
  const balance = n(input.balance);
  const outcome: ReceiptOutcome =
    Math.abs(balance) <= EPS
      ? 'settled'
      : balance > 0
        ? 'company_owes'
        : 'worker_owes';
  return { lines, balance, outcome };
}

// ─── «Ishlab topilgan» qayerdan chiqdi ────────────────────────────────
//
// Kvitansiyada «Ishlab topilgan: 332 900» yolg'iz turganda hech narsa
// aytmasdi — foydalanuvchi «bu pul qayerdan keldi?» deb so'rardi. Server
// (`getAccount` → `earnedSources`) raqamni MANBALARGA bo'lib beradi va
// ularning yig'indisi aynan `earned` ga teng: oklad/kunlik bo'laklar,
// bajarilgan ish, muhrlangan oylar. Mukofot, jarima, cho'ntak chiqimi va
// berilgan pul esa jurnal yozuvlaridan ochiladi.

export interface EarnedBaseSegment {
  from: string;
  to: string;
  wageType: string;
  rate: string | number;
  days: number;
  amount: string | number;
}

export interface EarnedSources {
  /** Hali muhrlanmagan oyna (`YYYY-MM-DD`). */
  openFrom: string | null;
  openTo: string | null;
  base: EarnedBaseSegment[];
  work: {
    amount: string | number;
    sqm: number;
    kg: number;
    piece: number;
    pickups: number;
    deliveries: number;
    orders: number;
  } | null;
  other: string | number | null;
  sealed: { from: string; to: string; amount: string | number }[];
}

export type EarnedDetail =
  | {
      kind: 'monthly' | 'daily';
      from: string;
      to: string;
      days: number;
      rate: number;
      amount: number;
    }
  | {
      kind: 'work';
      amount: number;
      /** Nol bo'lmagan o'lchovlar, tartib bilan. */
      units: { key: WorkUnitKey; value: number }[];
    }
  | { kind: 'other'; amount: number }
  | { kind: 'sealed'; from: string; to: string; amount: number };

export type WorkUnitKey =
  | 'sqm'
  | 'kg'
  | 'piece'
  | 'orders'
  | 'pickups'
  | 'deliveries';

const WORK_UNIT_ORDER: WorkUnitKey[] = [
  'sqm',
  'kg',
  'piece',
  'orders',
  'pickups',
  'deliveries',
];

/**
 * Manbalar qatori: avval hali muhrlanmagan oyna (eng yangi pul), keyin
 * muhrlangan oylar (eng yangisi tepada). Nol bo'laklar tushib qoladi.
 */
export function buildEarnedDetails(
  sources: EarnedSources | null | undefined,
): EarnedDetail[] {
  if (!sources) return [];
  const n = (v: string | number | null | undefined) => Number(v ?? 0) || 0;
  const out: EarnedDetail[] = [];

  for (const seg of sources.base) {
    if (seg.wageType !== 'monthly' && seg.wageType !== 'daily') continue;
    if (n(seg.amount) <= EPS) continue;
    out.push({
      kind: seg.wageType,
      from: seg.from,
      to: seg.to,
      days: seg.days,
      rate: n(seg.rate),
      amount: n(seg.amount),
    });
  }

  if (sources.work && n(sources.work.amount) > EPS) {
    const work = sources.work;
    out.push({
      kind: 'work',
      amount: n(work.amount),
      units: WORK_UNIT_ORDER.map((key) => ({ key, value: n(work[key]) })).filter(
        (u) => u.value > EPS,
      ),
    });
  }

  if (Math.abs(n(sources.other)) > EPS) {
    out.push({ kind: 'other', amount: n(sources.other) });
  }

  for (const s of sources.sealed) {
    if (n(s.amount) <= EPS) continue;
    out.push({ kind: 'sealed', from: s.from, to: s.to, amount: n(s.amount) });
  }

  return out;
}

/** Kvitansiya qatori qaysi jurnal yozuvlaridan ochiladi. */
export const RECEIPT_LINE_TX_KINDS: Record<
  Exclude<ReceiptLineKey, 'earned'>,
  readonly string[]
> = {
  bonus: ['bonus'],
  penalty: ['penalty'],
  pocketExpenses: ['expense_due'],
  paid: ['advance', 'settlement', 'bonus_payout', 'reimbursement'],
};

/**
 * Qator ostidagi yozuvlar: eng yangisi tepada, `limit` tadan ortig'i
 * «yana N ta» bo'lib qoladi (to'liq ro'yxat pastdagi jurnalda).
 */
export function receiptLineEntries<
  T extends { kind: string; date: string; amount: string | number },
>(
  key: ReceiptLineKey,
  transactions: readonly T[] | null | undefined,
  limit = 3,
): { shown: T[]; more: number } {
  if (key === 'earned' || !transactions) return { shown: [], more: 0 };
  const kinds = RECEIPT_LINE_TX_KINDS[key];
  const rows = transactions
    .filter((tx) => kinds.includes(tx.kind) && Number(tx.amount) > EPS)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return { shown: rows.slice(0, limit), more: Math.max(0, rows.length - limit) };
}

/**
 * Oy chegarasiga to'g'ri keladigan oraliqmi (`2026-08-01…2026-08-31`) —
 * shunda u «Avgust 2026» bo'lib, aks holda kunlar bilan yoziladi.
 */
export function isWholeMonthRange(from: string, to: string): boolean {
  const f = /^(\d{4})-(\d{2})-(\d{2})$/.exec(from);
  const e = /^(\d{4})-(\d{2})-(\d{2})$/.exec(to);
  if (!f || !e || f[1] !== e[1] || f[2] !== e[2] || f[3] !== '01') return false;
  const last = new Date(Date.UTC(Number(e[1]), Number(e[2]), 0)).getUTCDate();
  return Number(e[3]) === last;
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
