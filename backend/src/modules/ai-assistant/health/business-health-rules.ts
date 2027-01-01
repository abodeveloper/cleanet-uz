import { UserRole } from '../../../common/enums';
import {
  DEFAULT_HEALTH_RULES,
  type ThresholdPair,
} from '../../../common/settings/health-rules';
import { formatSom } from '../../../common/utils/money.util';
import {
  lastYearText,
  SEASON_UNKNOWN_TEXT,
  type Season,
} from '../analytics/seasonality';

/**
 * Biznes salomatligi — muammoni LLM EMAS, shu qoidalar topadi.
 *
 * Nega: model raqamni o‘ylab topishi mumkin, «kamchilik qayerda?» degan
 * savolga esa javob RAQAM bilan isbotlanishi kerak. Shuning uchun har
 * tekshiruv bazadan aniq son oladi (`BusinessHealthService`), hukm esa shu
 * yerdagi sof funksiyada — chegaralar bitta joyda va test qilinadi.
 * Model faqat topilganini tushuntiradi va ustuvorlik beradi.
 *
 * Har hukm o‘tgan davr bilan SOLISHTIRADI: «qayta yuvish 6%» o‘zicha hech
 * narsa demaydi, «4% dan 6% ga oshdi» esa muammo.
 */

export type HealthArea =
  'workshop' | 'quality' | 'sales' | 'money' | 'losses' | 'customers' | 'staff';

export type HealthSeverity = 'critical' | 'warning' | 'info';

export type HealthFinding = {
  id: string;
  area: HealthArea;
  severity: HealthSeverity;
  /** Bitta jumla — muammo nima. */
  title: string;
  /** Raqamli dalillar (har biri alohida qator). */
  facts: string[];
  /** Nima qilish kerak — 1–2 amaliy qadam. */
  action: string;
  /** Ko‘rish uchun menyu sahifasi (href). */
  href?: string;
};

/** Pul sohasi faqat rahbarga: menejerda moliya sahifalari yo‘q. */
export const HEALTH_AREAS_BY_ROLE: Partial<Record<UserRole, HealthArea[]>> = {
  [UserRole.COMPANY_ADMIN]: [
    'workshop',
    'quality',
    'sales',
    'money',
    'losses',
    'customers',
    'staff',
  ],
  [UserRole.MANAGER]: [
    'workshop',
    'quality',
    'sales',
    'losses',
    'customers',
    'staff',
  ],
};

export const SEVERITY_ORDER: Record<HealthSeverity, number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

/** Tahlil oynasi (kun) — joriy va undan oldingi teng oyna solishtiriladi. */
export const HEALTH_WINDOW_DAYS = 30;

// ─── Yordamchilar ──────────────────────────────────────────────────────────

export function pct(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

/**
 * Oldingi davr bilan solishtirish. «o‘tgan 30 kun» EMAS — o‘zbekchada u
 * aynan oxirgi 30 kunni bildiradi va rahbar bir davr uchun ikki raqam
 * ko‘rardi.
 */
/** «33.3» → «33,3» — o‘zbekchada o‘nlik vergul bilan. */
export function num(value: number): string {
  return String(value).replace('.', ',');
}

function trend(prev: number, cur: number, unit = '%'): string {
  if (prev === cur)
    return `undan oldingi ${HEALTH_WINDOW_DAYS} kunda ham ${num(cur)}${unit} edi`;
  return `undan oldingi ${HEALTH_WINDOW_DAYS} kunda ${num(prev)}${unit} edi`;
}

export function hoursText(hours: number): string {
  if (hours < 24) return `${Math.max(1, Math.round(hours))} soat`;
  const days = Math.floor(hours / 24);
  const rest = Math.round(hours - days * 24);
  return rest > 0 ? `${days} kun ${rest} soat` : `${days} kun`;
}

/**
 * Topilma dalilidagi muddat — «11 kundan beri», «5 soatdan beri».
 * «11 kun 16 soat oldin» kabi aniqlik rahbarga kerak emas va jumlani
 * o'qib bo'lmaydigan qilardi; sutkadan oshsa faqat kun.
 */
export function sinceText(hours: number): string {
  return `${durationText(hours)}dan beri`;
}

/** «5 soat», «11 kun» — sutkadan oshsa faqat kun. */
export function durationText(hours: number): string {
  if (hours < 24) return `${Math.max(1, Math.round(hours))} soat`;
  return `${Math.floor(hours / 24)} kun`;
}

const STAGE_LABEL: Record<string, string> = {
  pending_intake: 'Tsexga qabul',
  before_work: 'Qo‘shimcha ish',
  wash_queue: 'Yuvish navbati',
  washing: 'Yuvish',
  drying: 'Quritish',
  after_work: 'Qo‘shimcha ish',
  pack_queue: 'Qadoqlash navbati',
  packaging: 'Qadoqlash',
  pending_storage: 'Omborga qo‘yish',
};

// ─── Sex ───────────────────────────────────────────────────────────────────

export type StuckStageRow = {
  stage: string;
  count: number;
  oldestHours: number;
};

/** Bosqichda me’yordan uzoq turgan buyumlar — tiqilish qayerda. */
export function judgeStuckStages(rows: StuckStageRow[]): HealthFinding | null {
  const stuck = rows
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count);
  if (stuck.length === 0) return null;
  const total = stuck.reduce((s, r) => s + r.count, 0);
  const oldest = Math.max(...stuck.map((r) => r.oldestHours));
  const worst = stuck[0];
  return {
    id: 'stuck_stage',
    area: 'workshop',
    // Belgi endi soatlarda chiqadi; jiddiy esa — bir sutkadan oshgani, aks holda
    // oddiy ish kuni ham har kuni «jiddiy» bo'lib turardi.
    severity:
      oldest >= 72 || (total >= 5 && oldest >= 24) ? 'critical' : 'warning',
    // Bitta bosqich — «ko'pi» deyilmaydi va dalil sarlavhani takrorlamaydi.
    title:
      stuck.length === 1
        ? `«${STAGE_LABEL[worst.stage] ?? worst.stage}» bosqichida ${total} ta buyum odatdagidan uzoq turibdi`
        : `Tsexda ${total} ta buyum odatdagidan uzoq turibdi — ko‘pi «${STAGE_LABEL[worst.stage] ?? worst.stage}» bosqichida`,
    facts:
      stuck.length === 1
        ? [
            total === 1
              ? `${sinceText(worst.oldestHours).replace(/^./, (c) => c.toUpperCase())} turibdi`
              : `Eng uzog‘i ${sinceText(worst.oldestHours)} turibdi`,
          ]
        : stuck.map(
            (r) =>
              `«${STAGE_LABEL[r.stage] ?? r.stage}» bosqichida ${r.count} ta buyum, eng uzog‘i ${sinceText(r.oldestHours)}`,
          ),
    action:
      'Shu bosqichdagi buyumlarni ko‘rib chiqing: ish kimda qotgan yoki odam yetmayaptimi; kerak bo‘lsa buyurtmani shoshilinch qiling.',
    href: '/workshop/overview',
  };
}

export type OverdueOpenMetrics = {
  overdue: number;
  openWithPromise: number;
  oldestHours: number;
};

/** Tayyor bo‘lish muddati o‘tgan va hali tayyor bo‘lmagan (yoki kelishilgan yetkazish vaqti o‘tgan) buyurtmalar. */
export function judgeOverdueOpen(m: OverdueOpenMetrics): HealthFinding | null {
  if (m.overdue === 0) return null;
  const share = pct(m.overdue, m.openWithPromise);
  return {
    id: 'overdue_open',
    area: 'workshop',
    // Kichik namunada foiz hukm qilmaydi: 1 tadan 1 tasi — «100%» emas.
    severity:
      m.overdue >= 10 || (m.openWithPromise >= 5 && share >= 20)
        ? 'critical'
        : 'warning',
    title: `${m.overdue} ta buyurtma muddatidan kechikmoqda`,
    facts: [
      m.openWithPromise >= 5
        ? `Muddati bor ${m.openWithPromise} ta ochiq buyurtmadan ${m.overdue} tasi kechikmoqda (${num(share)}%)`
        : `Muddati bor ${m.openWithPromise} ta ochiq buyurtmadan ${m.overdue} tasi kechikmoqda`,
      `Eng ko‘p kechikkanining muddati ${durationText(m.oldestHours)} oldin o‘tgan`,
    ],
    action:
      'Kechikkan buyurtmalarni oching, mijozga qo‘ng‘iroq qilib yangi muddat kelishing va ishni shoshilinch qiling.',
    href: '/orders?deadline=overdue',
  };
}

export type LateCompletionMetrics = {
  late: number;
  /** Muddati kelgan buyurtmalar, tugamagani ham (`due-orders.util`). */
  due: number;
  prevLate: number;
  prevDue: number;
};

/** Muddati kelgan buyurtmalarning necha foizi kechikkan — trend. */
export function judgeLateCompletion(
  m: LateCompletionMetrics,
  t: ThresholdPair = DEFAULT_HEALTH_RULES.latePct,
): HealthFinding | null {
  if (m.due < 5) return null;
  const cur = pct(m.late, m.due);
  const prev = pct(m.prevLate, m.prevDue);
  const worse = m.prevDue >= 5 && cur - prev >= 5;
  if (cur < t.warn && !worse) return null;
  return {
    id: 'late_completion',
    area: 'workshop',
    severity: cur >= t.crit ? 'critical' : 'warning',
    title: `Buyurtmalarning ${num(cur)}% i muddatida tayyor bo‘lmagan`,
    facts: [
      `Oxirgi ${HEALTH_WINDOW_DAYS} kunda muddati kelgan ${m.due} ta buyurtmadan ${m.late} tasi vaqtida tayyor bo‘lmagan`,
      m.prevDue > 0 ? `Solishtirish uchun: ${trend(prev, cur)}` : '',
    ].filter(Boolean),
    action:
      '«Tsex → Umumiy» sahifasidagi «Tahlil» bo‘limida har bir buyurtma nega kechikkani yozilgan: ko‘p takrorlangan sababdan boshlang. «Muddat qisqa berilgan» ko‘p bo‘lsa, tayyor bo‘lish muddati sozlamasini uzaytiring.',
    href: '/workshop/overview',
  };
}

export type ReadyIdleMetrics = { count: number; oldestHours: number };

/** Tayyor, lekin yetkazish rejalashtirilmagan va omborga ham qo‘yilmagan. */
export function judgeReadyIdle(m: ReadyIdleMetrics): HealthFinding | null {
  if (m.count === 0) return null;
  return {
    id: 'ready_idle',
    area: 'workshop',
    severity: m.count >= 10 ? 'critical' : 'warning',
    title: `${m.count} ta tayyor buyurtma 3 kundan beri mijozga yetkazilmagan va yetkazish rejalashtirilmagan`,
    facts: [`Eng uzoq kutayotgani ${sinceText(m.oldestHours)} tayyor`],
    action:
      'Mijozlarga qo‘ng‘iroq qilib yetkazish vaqtini kelishing yoki buyurtmani omborga o‘tkazing — javon bo‘shasin, pul ham tezroq tushadi.',
    href: '/ready-orders',
  };
}

// ─── Sifat ─────────────────────────────────────────────────────────────────

export type RewashWorkerRow = { name: string; washed: number; rewash: number };

export type RewashMetrics = {
  washed: number;
  rewash: number;
  prevWashed: number;
  prevRewash: number;
  workers: RewashWorkerRow[];
};

/** Qayta yuvish ulushi — va u kimda yuqori. */
export function judgeRewash(
  m: RewashMetrics,
  t: ThresholdPair = DEFAULT_HEALTH_RULES.rewashPct,
): HealthFinding | null {
  if (m.washed < 10) return null;
  const cur = pct(m.rewash, m.washed);
  const prev = pct(m.prevRewash, m.prevWashed);
  const worse = m.prevWashed >= 10 && cur - prev >= 2;
  const outliers = m.workers
    .filter((w) => w.washed >= 5)
    .map((w) => ({ ...w, rate: pct(w.rewash, w.washed) }))
    .filter((w) => w.rate >= 10 && w.rate >= cur * 2)
    .sort((a, b) => b.rate - a.rate)
    .slice(0, 3);
  if (cur < t.warn && !worse && outliers.length === 0) return null;
  return {
    id: 'rewash',
    area: 'quality',
    severity: cur >= t.crit ? 'critical' : 'warning',
    title:
      outliers.length > 0
        ? `Qayta yuvish ${num(cur)}% — asosan ${outliers.map((o) => o.name).join(', ')} yuvgan buyumlarda`
        : `Qayta yuvishga qaytgan buyumlar ${num(cur)}%`,
    facts: [
      `Oxirgi ${HEALTH_WINDOW_DAYS} kunda yuvilgan ${m.washed} ta buyumdan ${m.rewash} tasi qayta yuvishga qaytgan`,
      m.prevWashed > 0 ? `Solishtirish uchun: ${trend(prev, cur)}` : '',
      ...outliers.map(
        (o) =>
          `${o.name} yuvgan ${o.washed} ta buyumdan ${o.rewash} tasi qaytgan (${num(o.rate)}%)`,
      ),
    ].filter(Boolean),
    action:
      'Qayta yuvish sabablarini ko‘ring (dog‘, hid, yirtiq); bir xodimda yuqori bo‘lsa — u bilan alohida gaplashing yoki o‘qiting.',
    href: '/rewash',
  };
}

export type LowRatingMetrics = {
  low: number;
  rated: number;
  complaints: number;
  prevLow: number;
};

/** Past baho (1–3 ⭐) va sifat qo‘ng‘irog‘idagi shikoyatlar. */
export function judgeLowRatings(m: LowRatingMetrics): HealthFinding | null {
  const total = m.low + m.complaints;
  if (total === 0) return null;
  return {
    id: 'low_ratings',
    area: 'quality',
    severity: total >= 5 ? 'critical' : 'warning',
    // Nol qism aytilmaydi: «0 ta past baho va 2 ta shikoyat» emas.
    title: `Oxirgi ${HEALTH_WINDOW_DAYS} kunda ${[
      m.low > 0 ? `${m.low} ta past baho` : '',
      m.complaints > 0 ? `${m.complaints} ta shikoyat` : '',
    ]
      .filter(Boolean)
      .join(' va ')}`,
    facts: [
      m.rated > 0 && m.low > 0
        ? `Baho qo‘ygan ${m.rated} ta mijozdan ${m.low} tasi 3 ⭐ yoki past qo‘ygan`
        : '',
      `Undan oldingi ${HEALTH_WINDOW_DAYS} kunda past baho: ${m.prevLow} ta`,
    ].filter(Boolean),
    action:
      'Past baho qo‘ygan mijozlarning izohini o‘qing va ularga qo‘ng‘iroq qiling — norozi mijoz qaytmaydi va boshqalarga aytadi.',
    href: '/follow-ups/quality',
  };
}

// ─── Savdo ─────────────────────────────────────────────────────────────────

export type SalesTrendMetrics = { orders: number; prevOrders: number };

/**
 * Pasayishni MAVSUM bilan hukm qilish (`analytics/seasonality.ts`).
 * - o'tgan yil ma'lum: hukm mavsumdan tashqari qismga — o'tgan yil ham
 *   shuncha tushgan bo'lsa topilma yo'q;
 * - noma'lum (`season` berilmagan yoki tarix yo'q): xom o'zgarish, lekin
 *   «jiddiy» EMAS va «mavsumiy bo'lishi mumkin» deb aytiladi;
 * - `season` umuman uzatilmasa — eski xatti-harakat (testlar, chat).
 */
export function judgeDrop(
  change: number,
  t: ThresholdPair,
  s?: Season,
): { severity: HealthSeverity; fact: string } | null {
  if (s?.known) {
    const eff = s.adjustedPct;
    if (eff > -t.warn) return null;
    return {
      severity: eff <= -t.crit ? 'critical' : 'warning',
      fact: `${lastYearText(s)} — bu yil odatdagidan ${Math.abs(eff)} punkt ko‘proq tushdi`,
    };
  }
  if (change > -t.warn) return null;
  if (!s) {
    return { severity: change <= -t.crit ? 'critical' : 'warning', fact: '' };
  }
  return { severity: 'warning', fact: SEASON_UNKNOWN_TEXT };
}

/** Yangi buyurtmalar soni — o‘sish yoki pasayish. */
export function judgeSalesTrend(
  m: SalesTrendMetrics,
  t: ThresholdPair = DEFAULT_HEALTH_RULES.salesDropPct,
  s?: Season,
): HealthFinding | null {
  if (m.prevOrders < 10) return null;
  const change = Math.round(((m.orders - m.prevOrders) / m.prevOrders) * 100);
  const verdict = judgeDrop(change, t, s);
  if (!verdict) return null;
  return {
    id: 'sales_trend',
    area: 'sales',
    severity: verdict.severity,
    title: `Yangi buyurtmalar ${Math.abs(change)}% kamaygan`,
    facts: [
      `Oxirgi ${HEALTH_WINDOW_DAYS} kunda ${m.orders} ta, undan oldingi ${HEALTH_WINDOW_DAYS} kunda ${m.prevOrders} ta buyurtma ochilgan`,
      verdict.fact,
    ].filter(Boolean),
    action:
      'Doimiy mijozlarga eslatma yoki aksiya yuboring; mavsumiy pasayishmi yoki mijoz yo‘qotyapsizmi — «Murojaatlar bo‘yicha» hisobotidan tekshiring.',
    href: '/customer-results',
  };
}

export type CancellationMetrics = {
  cancelled: number;
  created: number;
  prevCancelled: number;
  prevCreated: number;
  topReason: string | null;
};

export function judgeCancellations(
  m: CancellationMetrics,
  t: ThresholdPair = DEFAULT_HEALTH_RULES.cancelPct,
): HealthFinding | null {
  if (m.created < 10) return null;
  const cur = pct(m.cancelled, m.created);
  const prev = pct(m.prevCancelled, m.prevCreated);
  const worse = m.prevCreated >= 10 && cur - prev >= 5;
  if (cur < t.warn && !worse) return null;
  return {
    id: 'cancellations',
    area: 'sales',
    severity: cur >= t.crit ? 'critical' : 'warning',
    title: `Buyurtmalarning ${num(cur)}% i bekor qilingan`,
    facts: [
      `Oxirgi ${HEALTH_WINDOW_DAYS} kunda ochilgan ${m.created} ta buyurtmadan ${m.cancelled} tasi bekor qilingan`,
      m.prevCreated > 0 ? `Solishtirish uchun: ${trend(prev, cur)}` : '',
      m.topReason ? `Eng ko‘p sabab: ${m.topReason}` : '',
    ].filter(Boolean),
    action:
      'Bekor qilish sabablarini ko‘ring: narx, kechikish yoki haydovchi bormagani bo‘lsa — shu jarayonni tuzating.',
    href: '/orders?stage=closed&status=cancelled',
  };
}

// ─── Pul ───────────────────────────────────────────────────────────────────

export type RevenueMetrics = { revenue: number; prevRevenue: number };

export function judgeRevenue(
  m: RevenueMetrics,
  t: ThresholdPair = DEFAULT_HEALTH_RULES.revenueDropPct,
  s?: Season,
): HealthFinding | null {
  if (m.prevRevenue <= 0) return null;
  const change = Math.round(
    ((m.revenue - m.prevRevenue) / m.prevRevenue) * 100,
  );
  const verdict = judgeDrop(change, t, s);
  if (!verdict) return null;
  return {
    id: 'revenue_trend',
    area: 'money',
    severity: verdict.severity,
    title: `Tushum ${Math.abs(change)}% kamaygan`,
    facts: [
      `Oxirgi ${HEALTH_WINDOW_DAYS} kunda ${formatSom(m.revenue)}, undan oldingi ${HEALTH_WINDOW_DAYS} kunda ${formatSom(m.prevRevenue)}`,
      verdict.fact,
    ].filter(Boolean),
    action:
      'Buyurtmalar soni kamayganmi yoki o‘rtacha chek — «Foyda va zarar» va «Murojaatlar bo‘yicha» hisobotidan aniqlang.',
    href: '/reports/finance',
  };
}

export type CashShortageRow = { name: string; days: number; amount: number };

export type CashShortageMetrics = {
  days: number;
  amount: number;
  byPerson: CashShortageRow[];
};

/** Kunlik yopishda kamomad — kimda takrorlanyapti. */
export function judgeCashShortage(
  m: CashShortageMetrics,
): HealthFinding | null {
  if (m.days === 0) return null;
  const repeat = m.byPerson.filter((p) => p.days >= 2);
  return {
    id: 'cash_shortage',
    area: 'money',
    severity: m.days >= 3 || repeat.length > 0 ? 'critical' : 'warning',
    title: `Oxirgi ${HEALTH_WINDOW_DAYS} kunda ${m.days} kun kassa kam chiqqan — jami ${formatSom(m.amount)}`,
    facts: m.byPerson
      .slice(0, 3)
      .map(
        (p) =>
          `${p.name} yopgan ${p.days} kunda kassa kam chiqqan — jami ${formatSom(p.amount)}`,
      ),
    action:
      'Har kamomadning sababini «Yopilgan kunlar»da ko‘ring; bir odamda takrorlansa — javobgarlikka yozish yoki smena topshirishni joriy qilish kerak.',
    href: '/finance/closed-days',
  };
}

export type StaffCashRow = {
  name: string;
  amount: number;
  oldestHours: number;
};

export type StaffCashMetrics = {
  count: number;
  amount: number;
  byPerson: StaffCashRow[];
};

/** Xodim yig‘gan, lekin kassaga 24 soatdan beri topshirmagan pul. */
export function judgeStaffCash(m: StaffCashMetrics): HealthFinding | null {
  if (m.count === 0) return null;
  return {
    id: 'staff_cash',
    area: 'money',
    severity: m.byPerson.some((p) => p.oldestHours >= 72)
      ? 'critical'
      : 'warning',
    title: `Xodimlar qo‘lida 24 soatdan ortiq topshirilmagan ${formatSom(m.amount)} bor`,
    facts: m.byPerson
      .slice(0, 4)
      .map(
        (p) =>
          `${p.name} — ${formatSom(p.amount)}, ${sinceText(p.oldestHours)} topshirilmagan`,
      ),
    action:
      'Xodimlardan pulni kassaga topshirishni so‘rang — kassir qabul qilgunicha pul hech qaysi kassada yo‘q.',
    href: '/cash-handover',
  };
}

export type DebtMetrics = { total: number; overdue: number; debtors: number };

/** Mijozlar qarzi — ayniqsa 30 kundan eskisi. */
export function judgeDebt(
  m: DebtMetrics,
  t: ThresholdPair = DEFAULT_HEALTH_RULES.oldDebtPct,
): HealthFinding | null {
  if (m.total <= 0) return null;
  const share = pct(m.overdue, m.total);
  if (share < t.warn && m.overdue <= 0) return null;
  return {
    id: 'debt',
    area: 'money',
    severity:
      share >= t.crit ? 'critical' : share >= t.warn ? 'warning' : 'info',
    title: `Mijozlar qarzi ${formatSom(m.total)}, shundan ${formatSom(m.overdue)} 30 kundan eski`,
    facts: [
      `${m.debtors} ta mijoz qarzdor`,
      `Qarzning ${num(share)}% i 30 kundan beri to‘lanmagan`,
    ],
    action:
      'Eng katta va eng eski qarzdorlarga qo‘ng‘iroq qiling; to‘lov muddati qo‘yilmaganlarga muddat qo‘ying.',
    href: '/debtors',
  };
}

export type PendingQueueMetrics = {
  count: number;
  amount: number;
  oldestHours: number;
};

/** Rahbar qarorini kutayotgan pul ishlari (chiqim, kechish, o‘tkazma). */
export function judgePendingMoney(
  kind: 'expenses' | 'waivers' | 'transfers' | 'selfPayouts',
  m: PendingQueueMetrics,
): HealthFinding | null {
  if (m.count === 0) return null;
  // Sarlavha HAQIQIY muddatni aytadi: «1 kundan ortiq» deb yozib,
  // dalilda «7 kun» chiqsa, ikki gap bir-biriga zid ko'rinardi.
  const age = durationText(m.oldestHours);
  const many = m.count > 1;
  const spec = {
    expenses: {
      title: many
        ? `${m.count} ta chiqim tasdiq kutmoqda — eng uzog‘i ${age}dan beri`
        : `Chiqim ${age}dan beri tasdiq kutmoqda`,
      amount: 'Chiqimlar summasi',
      action:
        'Chiqimlarni tasdiqlang yoki rad eting — hal bo‘lmaguncha kassa kunini yopib bo‘lmaydi.',
      href: '/finance/expenses',
    },
    waivers: {
      title: many
        ? `${m.count} ta kechish so‘rovi javobsiz — eng uzog‘i ${age}dan beri`
        : `Kechish so‘rovi ${age}dan beri javobsiz`,
      amount: 'Kechish so‘ralgan summa',
      action:
        'So‘rovni tasdiqlang yoki rad eting — shungacha mijoz qancha qarzdorligi noaniq turadi.',
      href: '/finance/waivers',
    },
    transfers: {
      title: many
        ? `${m.count} ta pul o‘tkazmasi qabul qilinmagan — eng uzog‘i ${age}dan beri`
        : `Pul o‘tkazmasi ${age}dan beri qabul qilinmagan`,
      amount: 'O‘tkazmalar summasi',
      action:
        'Oluvchi «Qabul qildim» deyishi kerak — shungacha pul beruvchida hisoblanadi.',
      href: '/finance/cashboxes',
    },
    selfPayouts: {
      title: many
        ? `Kassirning ${m.count} ta so‘rovi javobsiz, eng uzog‘i ${age}dan beri`
        : `Kassirning o‘ziga pul olish so‘rovi ${age}dan beri javobsiz`,
      amount: 'So‘ralgan summa',
      action:
        '«Maosh berish» sahifasida so‘rovni tasdiqlang yoki rad eting. Shungacha kassir o‘z maoshini ololmaydi.',
      href: '/payroll/payday',
    },
  }[kind];
  return {
    id: `pending_${kind}`,
    area: 'money',
    severity: m.oldestHours >= 72 ? 'warning' : 'info',
    title: spec.title,
    facts: [`${spec.amount}: ${formatSom(m.amount)}`],
    action: spec.action,
    href: spec.href,
  };
}

// ─── Yo‘qotishlar ──────────────────────────────────────────────────────────

export type LossMetrics = {
  open: number;
  overdue: number;
  oldestHours: number;
};

export function judgeLosses(m: LossMetrics): HealthFinding | null {
  if (m.open === 0) return null;
  return {
    id: 'losses',
    area: 'losses',
    severity: m.overdue > 0 ? 'critical' : 'warning',
    title: `${m.open} ta topilmagan buyum ishi ochiq${m.overdue > 0 ? `, ${m.overdue} tasining muddati o‘tgan` : ''}`,
    facts: [`Eng uzoq ochiq turgan ish — ${sinceText(m.oldestHours)}`],
    action:
      'Har ishni yakunlang: topildimi, tovon to‘lanadimi yoki to‘lanmaydimi. Ochiq ish mijoz bilan nizoga olib keladi.',
    href: '/losses',
  };
}

// ─── Mijozlar ──────────────────────────────────────────────────────────────

export type CustomerQueueMetrics = {
  requests: number;
  requestsOldestHours: number;
  qualityCalls: number;
};

/** Javob kutayotgan murojaatlar (har kanal) va kechikkan sifat qo‘ng‘iroqlari. */
export function judgeCustomerQueues(
  m: CustomerQueueMetrics,
): HealthFinding | null {
  if (m.requests === 0 && m.qualityCalls === 0) return null;
  return {
    id: 'customer_queues',
    area: 'customers',
    severity:
      m.requests > 0 && m.requestsOldestHours >= 24 ? 'critical' : 'warning',
    title: [
      m.requests > 0
        ? `${m.requests} ta murojaat 2 soatdan ko‘p javob kutmoqda`
        : '',
      m.qualityCalls > 0
        ? `${m.qualityCalls} ta sifat qo‘ng‘irog‘i kechikkan`
        : '',
    ]
      .filter(Boolean)
      .join(', '),
    facts:
      m.requests > 0
        ? [
            `Eng uzoq kutayotgan mijoz ${sinceText(m.requestsOldestHours)} javob kutmoqda`,
          ]
        : [],
    action:
      '«Murojaatlar → Javob kutmoqda» dagilarga hozir javob bering — kutgan mijoz boshqa tsexga buyurtma beradi.',
    href: m.requests > 0 ? '/order-requests' : '/follow-ups/quality',
  };
}

// ─── Natija ────────────────────────────────────────────────────────────────

/**
 * Topilma → uning SABABINI ochadigan tool. Chuqurlashtirishning aniq
 * qismi: model ishlamay qolsa ham «kechikish bor» dan keyin aynan qaysi
 * buyurtmalar ekani olinadi.
 */
export const FINDING_DRILLDOWN: Record<string, string[]> = {
  overdue_open: ['problem_orders'],
  stuck_stage: ['problem_orders'],
  late_completion: ['problem_orders', 'staff_performance'],
  ready_idle: ['problem_orders'],
  rewash: ['rewash_breakdown'],
  lead_conversion: ['lead_results'],
  lead_response: ['lead_results'],
  missed_callbacks: ['lead_results'],
  loss_reason: ['lead_results'],
  low_ratings: ['rewash_breakdown', 'staff_performance'],
  sales_trend: ['lapsed_customers', 'services_report'],
  cancellations: ['lapsed_customers'],
  revenue_trend: ['pnl_report', 'services_report'],
  cash_shortage: ['cash_close_history'],
  // Pul — maosh ritmidagi tekshiruvlar (`money-health-rules.ts`).
  labor_share: ['staff_performance', 'pnl_report'],
  expense_growth: ['pnl_report'],
  net_result: ['pnl_report', 'services_report'],
  lapsed_customers: ['lapsed_customers'],
  service_trends: ['services_report'],
};

/** Jiddiylik tartibida, takrorsiz. */
export function drillDownsFor(findings: HealthFinding[]): string[] {
  const out: string[] = [];
  for (const f of sortFindings(findings)) {
    for (const name of FINDING_DRILLDOWN[f.id] ?? []) {
      if (!out.includes(name)) out.push(name);
    }
  }
  return out;
}

export function sortFindings(findings: HealthFinding[]): HealthFinding[] {
  return [...findings].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity],
  );
}

const AREA_LABEL: Record<HealthArea, string> = {
  workshop: 'Tsex va muddatlar',
  quality: 'Sifat',
  sales: 'Savdo',
  money: 'Pul',
  losses: 'Topilmagan buyumlar',
  customers: 'Mijozlar bilan ishlash',
  staff: 'Xodimlar va transport',
};

const SEVERITY_LABEL: Record<HealthSeverity, string> = {
  critical: 'JIDDIY',
  warning: 'E’TIBOR',
  info: 'MA’LUMOT',
};

/**
 * Model uchun matn. Tekshirilgan, lekin muammo topilmagan sohalar ham
 * aytiladi — aks holda model «u yerda ham muammo bo‘lishi mumkin» deb
 * o‘ylab topadi.
 */
export function formatHealthReport(
  findings: HealthFinding[],
  checkedAreas: HealthArea[],
  pageLabel: (href: string) => string | undefined,
): string {
  const sorted = sortFindings(findings);
  const counts = {
    critical: sorted.filter((f) => f.severity === 'critical').length,
    warning: sorted.filter((f) => f.severity === 'warning').length,
  };
  const lines = [
    `Tekshiruv natijasi: ${counts.critical} ta jiddiy, ${counts.warning} ta e’tibor talab qiladigan muammo (oxirgi ${HEALTH_WINDOW_DAYS} kun, undan oldingi ${HEALTH_WINDOW_DAYS} kun bilan solishtirilgan).`,
  ];
  sorted.forEach((f, i) => {
    const page = f.href ? pageLabel(f.href) : undefined;
    lines.push(
      '',
      `${i + 1}. [${SEVERITY_LABEL[f.severity]}] ${AREA_LABEL[f.area]}: ${f.title}`,
      ...f.facts.map((x) => `   - ${x}`),
      `   Tavsiya: ${f.action}`,
      ...(page ? [`   Sahifa: ${page}`] : []),
    );
  });
  const clean = checkedAreas.filter((a) => !sorted.some((f) => f.area === a));
  if (clean.length > 0) {
    lines.push(
      '',
      `Muammo topilmagan sohalar: ${clean.map((a) => AREA_LABEL[a]).join(', ')}.`,
    );
  }
  return lines.join('\n');
}
