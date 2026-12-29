import { metricChange, type MetricChange } from './insights-verdict';
import type { InsightFinding, InsightsAreas, InsightsKpi } from './types';
import type { SparkMetric } from './insights-trend';

/**
 * «Tahlil» ning olti yo'nalishi — sof qoidalar (egasi, 2026-12-23: «Tahlil juda
 * sodda, alohida yondashilmagan»). Har yo'nalish: holati, bir jumla, uchta
 * raqam, qo'shimchalar va o'z muammolari. AI yozmaydi: holat topilmalar va
 * raqamlardan chiqadi, shuning uchun AI o'chiq korxonada ham bor.
 */
export const INSIGHT_AREAS = ['sales', 'leads', 'workshop', 'delivery', 'money', 'staff'] as const;
export type InsightAreaKey = (typeof INSIGHT_AREAS)[number];

/** `none` — hukm uchun ma'lumot yo'q (masalan, davomat yuritilmaydi). */
export type AreaState = 'bad' | 'warn' | 'good' | 'none';

export type AreaValue = {
  kind: 'count' | 'percent' | 'money' | 'hours' | 'minutes' | 'sqm' | 'times' | 'days' | 'people';
  n: number | null;
};
export type AreaMetric = {
  key: string;
  value: AreaValue;
  /** `null` — solishtirilmaydi (hozirgi holat). */
  change: { value: MetricChange; kind: 'relative' | 'points' } | null;
  spark?: SparkMetric;
};
/** `key` — `insights.areas.text.*`; pul va vaqt ekranda yoziladi. */
export type AreaSentence = { key: string; params?: Record<string, number | string | AreaValue> };

export type AreaCard = {
  key: InsightAreaKey;
  state: AreaState;
  sentences: AreaSentence[];
  metrics: AreaMetric[];
  more: AreaMetric[];
  findings: InsightFinding[];
  href: string;
};

const HREF: Record<InsightAreaKey, string> = {
  sales: '/reports/orders',
  leads: '/customer-results',
  workshop: '/workshop/overview?view=analysis',
  delivery: '/operations/logistics',
  money: '/reports/finance',
  staff: '/reports/workforce',
};

const BY_CHECK: Record<string, InsightAreaKey> = {
  ready_idle: 'delivery',
  driver_punctuality: 'delivery',
  vehicle_violations: 'delivery',
  lapsed_customers: 'sales',
};
const BY_AREA: Record<InsightFinding['area'], InsightAreaKey> = {
  sales: 'sales',
  customers: 'leads',
  workshop: 'workshop',
  quality: 'workshop',
  losses: 'workshop',
  money: 'money',
  staff: 'staff',
};
/** Har muammoning bitta uyi bor. */
export const areaOfFinding = (f: Pick<InsightFinding, 'checkId' | 'area'>): InsightAreaKey =>
  BY_CHECK[f.checkId] ?? BY_AREA[f.area];

const metric = (
  key: string,
  kind: AreaValue['kind'],
  cur: number | null,
  prev?: number | null,
  higherIsBetter = true,
  spark?: SparkMetric,
): AreaMetric => {
  const points = kind === 'percent';
  return {
    key,
    value: { kind, n: cur },
    change:
      prev === undefined
        ? null
        : {
            value: metricChange(cur, prev, higherIsBetter, points ? 'points' : 'relative'),
            kind: points ? 'points' : 'relative',
          },
    ...(spark ? { spark } : {}),
  };
};
const share = (part: number, whole: number) =>
  whole >= 5 ? Math.round((part / whole) * 1000) / 10 : null;
const money = (n: number): AreaValue => ({ kind: 'money', n });
const minutes = (n: number): AreaValue => ({ kind: 'minutes', n });

const MIN_ATTENDANCE_GAP = 3;

type Draft = Omit<AreaCard, 'key' | 'state' | 'findings' | 'href'> & {
  /** Shulardan biri sezilarli yomonlashsa — «E'tibor kerak». */
  watch: AreaMetric[];
  empty: boolean;
  /** Solishtirmasdan ham ma'lum holat: zarar — e'tibor, kechikish yo'q — yaxshi. */
  known?: 'warn' | 'good';
};

/**
 * Oldingi davr bilan solishtirsa bo'ladimi: unda ish birinchi uchdan bir
 * qismida boshlangan bo'lishi kerak. Yangi korxonada 90 kunlik davr «oldingi 90
 * kun bilan solishtirilgan» derdi-yu, u yerda ma'lumot yo'q edi; chala davr esa
 * «5 baravar o'sdi» degan yolg'on o'sish beradi (2026-12-23).
 */
export function canCompare({ previous: { days } }: Pick<InsightsKpi, 'previous'>): boolean {
  // Eski server kunlarni yubormaydi — avvalgidek solishtiriladi.
  if (!days?.length) return true;
  const start = days.findIndex((d) => d.ordersCreated || d.ordersCompleted || d.itemsWashed || d.revenue);
  return start >= 0 && start <= days.length / 3;
}

const NO_SUMMARY: InsightsKpi['summary'] = {
  days: 0,
  revenue: 0,
  expenses: 0,
  ordersCreated: 0,
  ordersCompleted: 0,
  avgCheck: null,
  onTimePct: null,
  leadHoursAvg: null,
  rewashPct: null,
  cancelPct: null,
  returningPct: null,
  newCustomers: 0,
  areaWashed: 0,
  itemsWashed: 0,
};
const NO_LEADS: InsightsAreas['leads']['prev'] = {
  requests: 0,
  contacted: 0,
  converted: 0,
  lost: 0,
  medianFirstContactMin: null,
};


function sales({ summary: c, previous: { summary: p } }: InsightsKpi): Draft {
  const main = metric('ordersCreated', 'count', c.ordersCreated, p.ordersCreated, true, 'ordersCreated');
  const { pct, good } = main.change!.value;
  const text: AreaSentence = !c.ordersCreated
    ? { key: 'sales.none' }
    : pct == null
      ? { key: 'sales.noPrev', params: { cur: c.ordersCreated } }
      : {
          key: `sales.${good == null ? 'same' : good ? 'up' : 'down'}`,
          params: { pct: Math.abs(pct), cur: c.ordersCreated, prev: p.ordersCreated },
        };
  return {
    watch: [main],
    empty: !c.ordersCreated && !p.ordersCreated,
    sentences: [text],
    metrics: [
      main,
      // Menejerda pul yopiq (`revenue: null`) — bo'sh ko'rsatkich chizilmaydi.
      ...(c.revenue == null ? [] : [metric('avgCheck', 'money', c.avgCheck, p.avgCheck)]),
      metric('newCustomers', 'count', c.newCustomers, p.newCustomers),
    ],
    more: [
      metric('ordersCompleted', 'count', c.ordersCompleted, p.ordersCompleted),
      metric('returning', 'percent', c.returningPct, p.returningPct),
      metric('cancel', 'percent', c.cancelPct, p.cancelPct, false),
    ],
  };
}

function leads({ leads: { cur: c, prev: p, slowest } }: InsightsAreas): Draft {
  const main = metric('firstReply', 'minutes', c.medianFirstContactMin, p.medianFirstContactMin, false);
  const sentences: AreaSentence[] = c.requests
    ? [{ key: 'leads.line', params: { requests: c.requests, converted: c.converted } }]
    : [{ key: 'leads.none' }];
  if (c.medianFirstContactMin != null) {
    const { good } = main.change!.value;
    sentences.push(
      good == null || p.medianFirstContactMin == null
        ? { key: 'leads.reply', params: { time: minutes(c.medianFirstContactMin) } }
        : {
            key: good ? 'leads.faster' : 'leads.slower',
            params: { time: minutes(c.medianFirstContactMin), prev: minutes(p.medianFirstContactMin) },
          },
    );
  }
  if (slowest) {
    sentences.push({
      key: 'leads.slowest',
      params: { name: slowest.name, time: minutes(slowest.minutes), team: minutes(slowest.team) },
    });
  }
  const converted = metric('converted', 'percent', share(c.converted, c.requests), share(p.converted, p.requests));
  return {
    watch: [main, converted],
    empty: !c.requests && !p.requests,
    sentences,
    metrics: [
      metric('requests', 'count', c.requests, p.requests),
      converted,
      main,
    ],
    more: [metric('lost', 'count', c.lost, p.lost, false)],
  };
}

function workshop({ days, summary: c, previous: { summary: p } }: InsightsKpi): Draft {
  const due = days.reduce((n, d) => n + d.promisedCompleted, 0);
  const onTime = days.reduce((n, d) => n + d.onTimeCompleted, 0);
  const main = metric('onTime', 'percent', c.onTimePct, p.onTimePct, true, 'onTime');
  const rewash = metric('rewash', 'percent', c.rewashPct, p.rewashPct, false, 'rewash');
  return {
    watch: [main, rewash],
    empty: !due && !c.itemsWashed,
    sentences: [due ? { key: 'workshop.line', params: { due, onTime } } : { key: 'workshop.none' }],
    metrics: [
      main,
      metric('leadTime', 'hours', c.leadHoursAvg, p.leadHoursAvg, false),
      rewash,
    ],
    more: [metric('areaWashed', 'sqm', c.areaWashed, p.areaWashed)],
  };
}

function delivery({ delivery: { cur: c, prev: p } }: InsightsAreas): Draft {
  const main = metric('visitsOnTime', 'percent', share(c.onTime, c.visits), share(p.onTime, p.visits));
  return {
    watch: [main],
    empty: !c.visits,
    sentences: [
      c.visits ? { key: 'delivery.line', params: { visits: c.visits, onTime: c.onTime } } : { key: 'delivery.none' },
    ],
    metrics: [
      main,
      metric('visits', 'count', c.visits, p.visits),
      // Tashrif ko'paysa kechikkani ham ko'payadi — hukm foizda.
      metric('visitsLate', 'count', c.late),
    ],
    more: [],
  };
}

function moneyArea({ summary: c, previous: { summary: p } }: InsightsKpi, areas: NonNullable<InsightsAreas['money']>): Draft {
  const { shortage, debt } = areas;
  const [rev, prevRev, exp, prevExp] = [c.revenue ?? 0, p.revenue ?? 0, c.expenses ?? 0, p.expenses ?? 0];
  // «Foyda va zarar» bilan bir hisob: kassa kamomadi ham ayriladi.
  const cur = rev - exp - shortage.cur;
  const prev = prevRev - prevExp - shortage.prev;
  const main = metric('profit', 'money', cur, prev);
  const { good, pct } = main.change!.value;
  const empty = !rev && !exp;
  const hasPrev = prevRev + prevExp > 0 && pct != null;
  const sentences: AreaSentence[] = empty
    ? [{ key: 'money.none' }]
    : cur < 0
      ? [{ key: 'money.loss', params: { amount: money(-cur) } }]
      : !hasPrev
        ? [{ key: 'money.noPrev', params: { cur: money(cur) } }]
        : good == null
          ? [{ key: 'money.same', params: { cur: money(cur) } }]
          : [{ key: good ? 'money.up' : 'money.down', params: { cur: money(cur), prev: money(prev) } }];
  if (!empty && hasPrev && good === false) {
    // Foydani qaysi tomoni ko'proq kamaytirgan.
    sentences.push({ key: exp - prevExp >= prevRev - rev ? 'money.byExpense' : 'money.byRevenue' });
  }
  return {
    watch: [main],
    empty,
    known: cur < 0 ? 'warn' : undefined,
    sentences,
    metrics: [
      metric('revenue', 'money', rev, prevRev, true, 'revenue'),
      metric('expenses', 'money', exp, prevExp, false),
      main,
    ],
    more: [
      metric('debt', 'money', debt),
      ...(shortage.cur > 0 ? [metric('shortage', 'money', shortage.cur)] : []),
    ],
  };
}

function staff({ staff: { cur: c, prev: p } }: InsightsAreas, compare: boolean): Draft {
  const a = c.attendance;
  // Hech kim ishlamagan davrda «kechikish yo'q» maqtov emas.
  const idle = !c.people && !a?.late && !a?.absent;
  // Bir-ikki marta farq tasodif: foizi katta bo'lsa ham hukm chiqarilmaydi.
  const attendance = (key: string, kind: AreaValue['kind'], cur: number, prev: number | null): AreaMetric => {
    const m = metric(key, kind, cur, prev, false);
    if (prev == null || !m.change) return m;
    const good = (value: boolean | null) => ({ ...m, change: { ...m.change!, value: { ...m.change!.value, good: value } } });
    if (Math.abs(cur - prev) < MIN_ATTENDANCE_GAP) return good(null);
    // Noldan oshganda foiz yo'q, lekin yomonlashgani aniq.
    return prev === 0 && compare ? good(false) : m;
  };
  const marks = a
    ? [
        attendance('late', 'times', a.late, p.attendance?.late ?? null),
        attendance('absent', 'days', a.absent, p.attendance?.absent ?? null),
      ]
    : [];
  return {
    watch: marks,
    // Davomat yuritilmasa «yaxshi» deyishga asos yo'q.
    empty: !a || idle,
    // Oldin ham, hozir ham bir-ikkita bo'lsa foiz yo'q, lekin bu «ma'lumot kam» emas.
    known: a && ((!a.late && !a.absent) || (compare && marks.every((m) => m.change?.value.good !== false))) ? 'good' : undefined,
    sentences: [
      idle
        ? { key: 'staff.none' }
        : !a
          ? { key: 'staff.noAttendance', params: { people: c.people } }
          : !a.late && !a.absent
            ? { key: 'staff.fine', params: { people: c.people } }
            : { key: 'staff.line', params: { late: a.late, absent: a.absent } },
    ],
    metrics: [
      metric('people', 'people', c.people, p.people),
      ...marks,
    ],
    more: [],
  };
}

/** `areas.money` yo'q bo'lsa (menejer) «Pul» chizilmaydi. */
export function buildAreas(rawKpi: InsightsKpi, rawAreas: InsightsAreas, findings: InsightFinding[]): AreaCard[] {
  const compare = canCompare(rawKpi);
  const kpi = compare ? rawKpi : { ...rawKpi, previous: { ...rawKpi.previous, summary: NO_SUMMARY } };
  const areas: InsightsAreas = compare
    ? rawAreas
    : {
        ...rawAreas,
        leads: { ...rawAreas.leads, prev: NO_LEADS },
        delivery: { ...rawAreas.delivery, prev: { visits: 0, onTime: 0, late: 0 } },
        staff: { ...rawAreas.staff, prev: { people: 0, attendance: null } },
        money: rawAreas.money && { ...rawAreas.money, shortage: { ...rawAreas.money.shortage, prev: 0 } },
      };
  const drafts: Record<InsightAreaKey, Draft | null> = {
    sales: sales(kpi),
    leads: leads(areas),
    workshop: workshop(kpi),
    delivery: delivery(areas),
    money: areas.money ? moneyArea(kpi, areas.money) : null,
    staff: staff(areas, compare),
  };
  return INSIGHT_AREAS.flatMap((key): AreaCard[] => {
    const draft = drafts[key];
    if (!draft) return [];
    const { watch, empty, known, ...card } = draft;
    const own = findings.filter((f) => areaOfFinding(f) === key);
    const has = (s: InsightFinding['severity']) => own.some((f) => f.severity === s);
    // Ochiq ogohlantirishi bor yo'nalish hech qachon yashil emas.
    const state: AreaState = has('critical')
      ? 'bad'
      : has('warning')
        ? 'warn'
        : empty
          ? 'none'
          : known
            ? known
            : watch.some((m) => m.change?.value.good === false)
              ? 'warn'
              : // Solishtirishga narsa bo'lmasa «yaxshi» — asossiz gap.
                watch.every((m) => m.change?.value.pct == null)
                ? 'none'
                : 'good';
    return [{ key, state, ...card, findings: own, href: HREF[key] }];
  });
}

const RANK: Record<InsightFinding['severity'], number> = { critical: 0, warning: 1, info: 2 };

/** «Birinchi navbatda»: eng jiddiylari, ko'rilmagani oldin; ma'lumot kirmaydi. */
export function firstActions(findings: InsightFinding[], count = 3): InsightFinding[] {
  return findings
    .filter((f) => f.severity !== 'info')
    .sort(
      (a, b) =>
        RANK[a.severity] - RANK[b.severity] || Number(!!a.acknowledgedAt) - Number(!!b.acknowledgedAt),
    )
    .slice(0, count);
}

export type InsightsHeadline =
  | { key: 'none' | 'early' | 'allGood' | 'noProblems' }
  /** `problems` — ko'pi bilan ikki yo'nalishning eng og'ir muammosi (`checkId`). */
  | { key: 'up' | 'down' | 'problems'; problems: string[] };

/** Sahifaning birinchi gapi: buyurtma qanday ketyapti va eng og'ir ikki muammo. */
export function insightsHeadline(cards: AreaCard[], findings: InsightFinding[]): InsightsHeadline {
  // Tartib «Birinchi navbatda» bilan bir xil: sarlavha boshqa ishni birinchi demasin.
  const worst = firstActions(findings, findings.length);
  // Har yo'nalishdan bittadan: ikkala gap ham tsex haqida bo'lib qolmasin.
  const byArea = new Map<InsightAreaKey, string>();
  for (const f of worst) {
    const area = areaOfFinding(f);
    if (f.severity === worst[0]!.severity && !byArea.has(area)) byArea.set(area, f.checkId);
  }
  const problems = [...byArea.values()].slice(0, 2);
  if (!problems.length) {
    if (cards.every((c) => c.state === 'none')) return { key: 'none' };
    if (cards.some((c) => c.state === 'warn')) return { key: 'noProblems' };
    // Ko'pi baholanmagan bo'lsa «hammasi joyida» deyishga asos yo'q.
    return { key: cards.filter((c) => c.state === 'none').length * 2 >= cards.length ? 'early' : 'allGood' };
  }
  const trend = cards.find((c) => c.key === 'sales')?.metrics[0]?.change?.value.good;
  // Buyurtma kamaygani muammolar orasida bo'lsa ikki marta aytilmaydi.
  const said = problems.some((id) => id === 'sales_trend' || id === 'anomaly_ordersCreated');
  return { key: trend == null || said ? 'problems' : trend ? 'up' : 'down', problems };
}
