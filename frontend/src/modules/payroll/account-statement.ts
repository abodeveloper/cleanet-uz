import type { PayReceiptState } from './types';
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

import type { PeriodMonth } from './period-summary';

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

/**
 * Mukofot/jarima qatorining MANBASI — backend `AdjustmentRowDetail`:
 * buyurtma va buyum, qayta yuvishda ish yozuvi (qachon ishlangan, kim
 * qachon qaytargan, nega) va kim yozgani. Ekran: `AdjustmentRowPanel`.
 */
export interface AdjustmentRowDetail {
  recordedBy: string | null;
  order: { id: string; number: number } | null;
  item: {
    code: string | null;
    service: string | null;
    unit: string | null;
    measure: number | null;
  } | null;
  rewash: {
    kind: 'payback' | 'penalty';
    role: string;
    workedAt: string | null;
    returnedAt: string | null;
    returnedBy: string | null;
    returnedByRole: string | null;
    byClient: boolean;
    category: string | null;
    extraCategories: string[];
    reason: string | null;
    measure: number | null;
    unitRate: number | null;
    share: number | null;
  } | null;
  lossCaseId: string | null;
}

/** «Rag'bat» qatorining tafsiloti — hisoblangan paytdagi qiymatlar. */
export interface IncentiveRowDetail {
  rule: string | null;
  metric?: 'washed_area' | 'packed_area' | 'on_site_area' | 'driver_orders';
  unit?: 'sqm' | 'orders';
  scope?: 'team' | 'individual';
  rewardKind?: 'per_unit' | 'fixed';
  /** Jamoaning umumiy summasi (qat'iy mukofot shundan bo'linadi). */
  pool?: number | null;
  /** Davr oxiri (`dayKey` — boshi). */
  periodTo?: string;
  dayKey?: string;
  measure?: number;
  rate?: number;
  amount?: number;
  teamTotal?: number | null;
  tier?: number | null;
  minimum?: number | null;
  contributors?: number | null;
  items?: Array<{
    orderId: string;
    orderNumber: number;
    itemCode: string | null;
    service: string;
    area: number;
    share: number;
    measure: number;
  }>;
}

export interface StatementRow {
  kind: StatementRowKind;
  day: string;
  amount: number;
  id?: string;
  note?: string | null;
  /** Mukofot: yozilishi bilan naqd berilgan (qoldiqqa ta'siri 0). */
  paidOut?: boolean;
  /**
   * Mukofot — RAG'BAT (jamoaning kunlik natijasi, tizim yozgan). Ekranda
   * «Mukofot» emas, «Rag'bat», ochilganda jamoa natijasi va shu kuni
   * yuvilgan gilamlar (`IncentiveRowPanel`). Backend: `incentiveDetails`.
   */
  incentive?: IncentiveRowDetail | null;
  /** Mukofot/jarima manbasi (buyum, qayta yuvish, kim yozgan). */
  detail?: AdjustmentRowDetail | null;
  penaltyType?: string | null;
  /** Berildi: advance | settlement | reimbursement (tahrir uchun). */
  paymentType?: string;
  /** Berildi va naqd mukofot: xodim olganini tasdiqlaganmi. */
  receipt?: PayReceiptState | null;
  by?: string | null;
  /** Xarajat: turkum va hali qaytarilmagan qismi. */
  category?: string;
  remainingDue?: number;
  /**
   * Shu xarajatni YOPISH uchun beriladigan summa — qaytarish eng eskisidan
   * taqsimlanadi, ya'ni undan oldingi qaytarilmaganlar ham kiradi.
   */
  reimburseToClose?: number;
  /** Ish: kunlik tarif va bajarilgan ish. */
  variable?: number;
  dailyBase?: number;
  dailyRate?: number;
  /** Kunlik stavka «har kuni» rejimida (ish bo'lmasa ham yozilgan). */
  dailyFixed?: boolean;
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
  | 'extra'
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
  /** Haydovchi: `perOrder` ichidagi uydagi ish haqi («Ilish»). */
  works?: { amount: number; names: string[] } | null;
  amount: number;
  /** Sex ishi: o'lcham va bajarilgan vaqt (statistika jadvali kabi). */
  itemId?: string | null;
  width?: number | null;
  length?: number | null;
  area?: number | null;
  quantity?: number | null;
  completedAt?: string | null;
  /** Haydovchi/operator: olib kelgan / yetkazgan / buyurtma ochilgan payt. */
  eventAt?: string | null;
}

export interface WorkOrderRef {
  id: string;
  number: number;
  amount: number;
  lines: WorkLine[];
  status?: string | null;
  orderTotal?: number | null;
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
  'extra',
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

/**
 * «Har kuni yoziladi» kunlik stavka — davr ichida BITTA blok (stavka
 * bo'yicha): «19–25 sentabr · 7 kun × 70 000». Har kalendar kun uchun bir
 * xil qator ko'chirmani bir xil satrlar bilan to'ldirardi (oyiga 30 ta).
 * «Faqat ishlagan kuni» qatorlari kunlarda qoladi — u yerda qaysi kun
 * ishlagani ma'lumotning o'zi.
 */
export function fixedDailyBlocks(days: StatementDay[]): SalaryBlock[] {
  const map = new Map<number, SalaryBlock>();
  for (const d of days) {
    for (const r of d.rows) {
      if (r.kind !== 'daily' || !r.dailyFixed) continue;
      const rate = r.dailyRate ?? r.amount;
      const b = map.get(rate) ?? { from: d.day, to: d.day, days: 0, rate, amount: 0 };
      if (d.day < b.from) b.from = d.day;
      if (d.day > b.to) b.to = d.day;
      b.days += 1;
      b.amount += r.amount;
      map.set(rate, b);
    }
  }
  return [...map.values()].sort((a, b) => (a.from < b.from ? 1 : -1));
}

/** Kunlar ro'yxati «har kuni» stavka qatorlarisiz (ular blokda). */
export function daysWithoutFixedDaily(days: StatementDay[]): StatementDay[] {
  return days
    .map((d) => ({ ...d, rows: d.rows.filter((r) => !(r.kind === 'daily' && r.dailyFixed)) }))
    .filter((d) => d.rows.length > 0);
}

/** Kunlar ro'yxati oylik ulushlarsiz; faqat ulushi bor kun tushib qoladi. */
export function daysWithoutSalary(days: StatementDay[]): StatementDay[] {
  return days
    .map((d) => ({ ...d, rows: d.rows.filter((r) => r.kind !== 'salary') }))
    .filter((d) => d.rows.length > 0);
}

/**
 * Ko'rinayotgan davr (server `resolveViewPeriod`). Haftalik jadvalda —
 * TO'LOV DAVRI (`week`, `key` = davr boshi), aks holda oy.
 */
export interface StatementPeriodView {
  kind: 'week' | 'month' | 'all';
  key: string;
  from: string | null;
  to: string;
  /** Haftalik davr to'lanadigan kun. */
  payday: string | null;
  prev: string | null;
  next: string | null;
  /** Odatiy (joriy) davr kaliti. */
  current: string;
  weekly: boolean;
}

export interface AccountStatement {
  /** Ko'rinayotgan davr — hafta yoki oy (eski serverda yo'q). */
  period?: StatementPeriodView;
  /**
   * QILINGAN, lekin buyurtmasi hali yopilmagan ish. Faqat joriy oyda keladi.
   * Qoldiqqa KIRMAYDI: haq buyurtma yopilgan kuni aniq summa bilan tushadi.
   */
  pendingWork?: { total: number; orders: PendingWorkOrder[] } | null;
  /** Pul qachon beriladi — server hisoblaydi (ritm + keyingi kun). */
  payout?: {
    rhythm: 'daily' | 'weekly' | 'monthly';
    /** Oklad (oylik) xodimmi — avans faqat unda bor. */
    salaried?: boolean;
    /** Korxona jadvali: haftalikda kun (1 = dushanba), oylikda sana. */
    weekday?: number;
    dayOfMonth?: number;
    nextDay: string | null;
    /**
     * Pul QISMLARI: asosiy maosh (o'z turiga qarab) va ish haqi (korxona
     * jadvali) — har birining keyingi to'lov kuni bilan.
     */
    components?: {
      kind: 'base' | 'work';
      rhythm: 'daily' | 'weekly' | 'monthly';
      wage?: 'monthly' | 'daily' | null;
      nextDay: string | null;
    }[];
    /** BUGUN beriladigan summa (hali muddati kelmagan qismlarsiz). */
    payable?: number;
    /**
     * Oylikchida: to'lov kuni beriladigan davr oxiri (o'tgan oy oxiri) va
     * TAXMINIY summa — qoldiq + shu kungacha qolgan oklad. Katta raqam
     * «bugungacha ishlab topilgan», bu esa «to'lov kuni qancha». Davr
     * tugagan bo'lsa (to'lov kuni keldi) kelmaydi.
     */
    periodEnd?: string;
    forecast?: number;
    /**
     * Oylikchida: «Oylik» deb HOZIR beriladigan summa (o'tgan oy uchun
     * qolgani). Undan ko'p berilsa server ortig'ini AVANS qilib yozadi.
     */
    due?: number | null;
  } | null;
  workerId: string;
  workerName: string;
  role: string;
  /** Ishdan ketgan bo'lsa oxirgi ish kuni — qoldiq YAKUNIY hisob. */
  leftOn?: string | null;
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
    cancelledBonus?: number;
    cancelledPenalty?: number;
  };
  days: StatementDay[];
  /** Faqat `month = 'all'` da — har oy bitta qator, yangisi tepada. */
  months?: PeriodMonth[];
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
 * «270 000 so'm × 1% + 5 000 so'm»; sex ishida har doim «× 100% ulush».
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
    if (d.works) core += ` (${d.works.names.join(', ')}: ${f.money(d.works.amount)})`;
  }
  // Sex ishida (stavka bilan) ulush HAR DOIM — 100% ham: buyumlar ko'pincha
  // jamoada ishlanadi va hisob aynan ulush bilan. Foizda (haydovchi,
  // operator) ulush tushunchasi yo'q.
  if (core && d.share > 0 && (d.unitRate ?? 0) > 0) {
    core += ` × ${f.share(Math.round(d.share * 1000) / 10)}`;
  }
  return core;
}

/**
 * Xodimda AVANS tushunchasi bormi — faqat OKLAD (oylik) xodimda: to'lov
 * kunidan oldin berilgan pul hali ishlab topilmagan, oylikdan ushlab
 * qolinadi. Kunlik va «faqat ish» xodimning qoldig'i ishlab topilgan pul —
 * uni jadvaldan oldin berish avans emas. `salaried` kelmasa (eski javob) —
 * ritm bo'yicha. Web, mobil va to'lov oynasi shu funksiyani chaqiradi.
 */
export function hasAdvance(
  payout: { rhythm: string; salaried?: boolean } | null | undefined,
): boolean {
  if (!payout) return false;
  return payout.salaried ?? payout.rhythm !== 'daily';
}

/**
 * Berilgan pul AVANSmi — YOZUVNING O'ZIDAN.
 *
 * Ilgari bu yerda joriy `payout.salaried` ham tekshirilardi va tarix
 * joriy sozlamaga qarab qayta o'qilardi: xodim oylikdan kunlikka
 * o'tkazilsa, o'tgan oylardagi «Avans» qatorlari jimgina oddiy
 * «Berildi» ga aylanardi — imzolangan qog'oz bilan ekran bir-biriga
 * to'g'ri kelmay qolardi.
 *
 * Endi yozuvga ishonish mumkin: server `advance` ni faqat oklad
 * xodimda qabul qiladi (`assertPaymentTypeAllowed`), ekranlar esa
 * taqiqlangan turni ko'rsatmaydi (`allowedPaymentKinds`).
 */
export function isAdvancePayout(
  row: Pick<StatementRow, 'kind' | 'paymentType'>,
): boolean {
  return row.kind === 'payout' && row.paymentType === 'advance';
}
