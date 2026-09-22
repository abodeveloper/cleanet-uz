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
  /** Kunlik maosh — ishlagan kun uchun. */
  | 'daily'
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
  /** Ish qatori: qaysi buyurtmalardan, har biridan qancha va NIMA qilingan. */
  orderRefs?: WorkOrderRef[];
  /** Oylik bo'lagining to'liq summasi (kunlik ulushlar yig'indisi). */
  segmentAmount?: number;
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

/** Xodim buyurtmada nima qilgan — backend `WorkLine` bilan bir xil. */
export type WorkLineRole =
  | 'washer'
  | 'packager'
  | 'on_site_washer'
  | 'pickup'
  | 'delivery'
  | 'operator';

export interface WorkLine {
  role: WorkLineRole;
  service: string | null;
  unit: string | null;
  measure: number;
}

/**
 * Bitta hisob qatori — «qanchadan hisoblandi?» (backend `WorkDetail`):
 * `measure × unitRate × share`, `base × percent% × share` yoki operatorda
 * `base × percent% + perOrder`.
 */
export interface WorkDetail {
  role: WorkLineRole;
  itemCode: string | null;
  service: string | null;
  unit: string | null;
  measure: number;
  share: number;
  unitRate: number | null;
  percent: number | null;
  base: number | null;
  perOrder: number | null;
  amount: number;
  /** Sex ishi: o'lcham va bajarilgan vaqt (statistika jadvali kabi). */
  itemId?: string | null;
  width?: number | null;
  length?: number | null;
  area?: number | null;
  quantity?: number | null;
  completedAt?: string | null;
}

export interface WorkOrderRef {
  id: string;
  number: number;
  amount: number;
  lines: WorkLine[];
  /** Eski javoblarda bo'lmasligi mumkin. */
  details?: WorkDetail[];
}

/** Yakunlanmagan buyurtmadagi ish — qoldiqqa kirmaydi (taxminiy). */
export interface PendingWorkOrder extends WorkOrderRef {
  status: string;
}

/** Birlik → `payroll.receipt.units.*` kaliti. */
export function unitKey(unit: string | null): 'sqm' | 'kg' | 'piece' | null {
  if (unit === 'sq_meter') return 'sqm';
  if (unit === 'kg') return 'kg';
  if (unit === 'piece') return 'piece';
  return null;
}

/**
 * Buyurtmadagi ish ROL bo'yicha: «Yuvish: Gilam 8,75 m², Ko'rpacha 2 dona ·
 * Qadoqlash: …». Tartib ish oqimi bo'yicha — o'qilishi tabiiy bo'lsin.
 */
const ROLE_ORDER: WorkLineRole[] = [
  'pickup',
  'washer',
  'on_site_washer',
  'packager',
  'delivery',
  'operator',
];

export function groupWorkLines(
  lines: WorkLine[],
): { role: WorkLineRole; items: { service: string; unit: string | null; measure: number }[] }[] {
  return ROLE_ORDER.map((role) => ({
    role,
    items: lines
      .filter((l) => l.role === role && l.service)
      .map((l) => ({ service: l.service!, unit: l.unit, measure: l.measure })),
    present: lines.some((l) => l.role === role),
  }))
    .filter((g) => g.present)
    .map(({ role, items }) => ({ role, items }));
}

/**
 * Oylik oklad kunlarga bo'lingan keladi (qoldiq shunday o'sadi), lekin
 * ekranda BITTA blok bo'lib turadi — «Bugun: Oylik maosh +416 667» go'yo
 * bugun tushgandek chalg'itardi. Bo'lak (`from`–`to`) bo'yicha yig'iladi.
 */
export interface SalaryBlock {
  from: string;
  to: string;
  days: number;
  rate: number;
  /** Shu oyga tushgan ulushlar yig'indisi. */
  amount: number;
}

export function salaryBlocks(days: StatementDay[]): SalaryBlock[] {
  const map = new Map<string, SalaryBlock>();
  for (const d of days) {
    for (const r of d.rows) {
      if (r.kind !== 'salary' || !r.from || !r.to) continue;
      const key = `${r.from}|${r.to}`;
      const b = map.get(key) ?? {
        from: r.from,
        to: r.to,
        days: r.days ?? 0,
        rate: r.rate ?? 0,
        amount: 0,
      };
      b.amount += r.amount;
      map.set(key, b);
    }
  }
  return [...map.values()].sort((a, b) => (a.from < b.from ? 1 : -1));
}

/** Kunlar ro'yxati oylik ulushlarsiz; faqat ulushi bor kun tushib qoladi. */
export function daysWithoutSalary(days: StatementDay[]): StatementDay[] {
  return days
    .map((d) => ({ ...d, rows: d.rows.filter((r) => r.kind !== 'salary') }))
    .filter((d) => d.rows.length > 0);
}

export interface AccountStatement {
  /**
   * QILINGAN, lekin buyurtmasi hali yopilmagan ish. Faqat joriy oyda keladi.
   * Qoldiqqa KIRMAYDI: haq buyurtma yopilgan kuni aniq summa bilan tushadi.
   */
  pendingWork?: { total: number; orders: PendingWorkOrder[] } | null;
  /** Pul qachon beriladi — server hisoblaydi (ritm + keyingi kun). */
  payout?: {
    rhythm: 'daily' | 'weekly' | 'semi_monthly' | 'monthly';
    /** Maosh turiga qarab (qo'lda tanlanmagan). */
    auto: boolean;
    nextDay: string | null;
  } | null;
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
    /** Ish haqi — oyliksiz. */
    earned: number;
    /** Oylik oklad. */
    salary: number;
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
    return (
      row.kind === 'work' ||
      row.kind === 'salary' ||
      row.kind === 'daily' ||
      row.kind === 'adjustment'
    );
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

/**
 * Hisob formulasi — «6 m² × 2 500 so'm», «280 000 so'm × 5%»,
 * «270 000 so'm × 1% + 5 000 so'm»; jamoada «× 50% ulush».
 * Oynada natija (`amount`) alohida ustunda turadi.
 */
export function workDetailFormula(
  d: WorkDetail,
  f: {
    money: (v: number) => string;
    number: (v: number) => string;
    unitLabel: (unit: string) => string;
    share: (pct: number) => string;
  },
): string {
  let core = '';
  if (d.unitRate != null && d.unitRate > 0) {
    const unit = d.unit ? ` ${f.unitLabel(d.unit)}` : '';
    core = `${f.number(d.measure)}${unit} × ${f.money(d.unitRate)}`;
  } else if (d.percent != null && d.base != null) {
    core = `${f.money(d.base)} × ${f.number(d.percent)}%`;
    if (d.perOrder) core += ` + ${f.money(d.perOrder)}`;
  } else if (d.perOrder) {
    core = f.money(d.perOrder);
  }
  if (core && d.share > 0 && d.share < 0.999) {
    core += ` × ${f.share(Math.round(d.share * 1000) / 10)}`;
  }
  return core;
}

/** Buyurtma ichidagi bir xil ish (rol + xizmat + tarif + ulush) — bitta qator. */
export interface AggregatedWorkLine {
  role: WorkLineRole;
  service: string | null;
  detail: WorkDetail;
}

/**
 * Buyurtma tafsilotini jadval uchun yig'adi: bir xil xizmat va tarifdagi
 * buyumlar qo'shiladi («2 dona × 8 000», har buyum alohida emas). Buyum
 * kodlari bo'yicha to'liq ro'yxat «Qanday hisoblandi» oynasida qoladi.
 */
export function aggregateOrderDetails(order: WorkOrderRef): AggregatedWorkLine[] {
  const out: AggregatedWorkLine[] = [];
  for (const d of order.details ?? []) {
    const same = out.find(
      (x) =>
        x.role === d.role &&
        x.service === d.service &&
        x.detail.unit === d.unit &&
        x.detail.unitRate === d.unitRate &&
        x.detail.percent === d.percent &&
        x.detail.base === d.base &&
        Math.abs(x.detail.share - d.share) < 0.0001,
    );
    if (same && d.unitRate != null) {
      same.detail = {
        ...same.detail,
        measure: same.detail.measure + d.measure,
        amount: same.detail.amount + d.amount,
        itemCode: null,
      };
    } else {
      out.push({ role: d.role, service: d.service, detail: { ...d } });
    }
  }
  return out;
}

/**
 * Kunning daromadi — kunlik maosh + ish haqi BITTA kartada, jami bilan.
 * Ikki alohida qatorda turganda «bugun qancha topdi?» degan savolga javob
 * yo'q edi (foydalanuvchi: «bir kunda tushgan summa bu kunlik maosh + ish
 * haqi, lekin shuni to'g'ri aks ettirolmayapmiz»). Qolgan qatorlar
 * (mukofot, jarima, berildi…) o'z holicha.
 */
export function splitDayIncome(rows: StatementRow[]): {
  income: { daily: StatementRow | null; work: StatementRow | null; total: number } | null;
  others: StatementRow[];
} {
  const daily = rows.find((r) => r.kind === 'daily') ?? null;
  const work = rows.find((r) => r.kind === 'work') ?? null;
  const others = rows.filter((r) => r !== daily && r !== work);
  if (!daily && !work) return { income: null, others };
  return {
    income: { daily, work, total: (daily?.amount ?? 0) + (work?.amount ?? 0) },
    others,
  };
}
