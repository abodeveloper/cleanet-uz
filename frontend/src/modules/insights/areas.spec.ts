import { describe, expect, it } from 'vitest';
import { areaOfFinding, buildAreas, canCompare, firstActions, insightsHeadline } from './areas';
import type { InsightArea, InsightFinding, InsightsAreas, InsightsKpi, InsightSummary } from './types';

const summary = (over: Partial<InsightSummary> = {}): InsightSummary => ({
  days: 30,
  revenue: 20_000_000,
  expenses: 8_000_000,
  ordersCreated: 100,
  ordersCompleted: 90,
  avgCheck: 200_000,
  onTimePct: 80,
  leadHoursAvg: 40,
  rewashPct: 1,
  cancelPct: 5,
  returningPct: 60,
  newCustomers: 10,
  areaWashed: 900,
  itemsWashed: 200,
  ...over,
});
const kpi = (cur: Partial<InsightSummary> = {}, prev: Partial<InsightSummary> = {}): InsightsKpi => ({
  from: '',
  to: '',
  days: [{ promisedCompleted: 50, onTimeCompleted: 40 } as InsightsKpi['days'][number]],
  summary: summary(cur),
  previous: { from: '', to: '', days: [], summary: summary(prev) },
});
const lead = { requests: 78, contacted: 78, converted: 31, lost: 32, medianFirstContactMin: 35 };
const areas = (over: Partial<InsightsAreas> = {}): InsightsAreas => ({
  leads: { cur: lead, prev: lead, slowest: null },
  delivery: { cur: { visits: 100, onTime: 82, late: 18 }, prev: { visits: 90, onTime: 74, late: 16 } },
  staff: {
    cur: { people: 12, attendance: { late: 0, absent: 0 } },
    prev: { people: 12, attendance: { late: 0, absent: 0 } },
  },
  money: { shortage: { cur: 0, prev: 0 }, debt: 0 },
  ...over,
});
const finding = (checkId: string, area: InsightArea, severity: InsightFinding['severity'], ack = false) =>
  ({ id: checkId, checkId, area, severity, acknowledgedAt: ack ? '2026-12-01' : null }) as InsightFinding;
const card = (key: string, k = kpi(), a = areas(), f: InsightFinding[] = []) =>
  buildAreas(k, a, f).find((c) => c.key === key)!;

describe('yo‘nalish holati', () => {
  it('ochiq ogohlantirishi bor yo‘nalish yashil emas, jiddiysi — muammo', () => {
    expect(card('delivery').state).toBe('good');
    expect(card('delivery', kpi(), areas(), [finding('ready_idle', 'workshop', 'warning')]).state).toBe('warn');
    expect(
      card('money', kpi(), areas(), [finding('debt', 'money', 'warning'), finding('payroll_overdue', 'money', 'critical')])
        .state,
    ).toBe('bad');
    expect(card('sales', kpi(), areas(), [finding('service_trends', 'sales', 'info')]).state).toBe('good');
  });

  it('muammo topilmasa ham asosiy raqam yomonlashsa — e’tibor; kichik o‘zgarish emas', () => {
    expect(card('sales', kpi({ ordersCreated: 80 })).state).toBe('warn');
    expect(card('sales', kpi({ ordersCreated: 97 })).state).toBe('good');
  });

  it('xodimlar: kelmagan kunlar oshsa ham e’tibor; bir-ikki marta farq — tasodif', () => {
    const with_ = (cur: { late: number; absent: number }, prev: { late: number; absent: number }) =>
      card('staff', kpi(), areas({ staff: { cur: { people: 9, attendance: cur }, prev: { people: 9, attendance: prev } } }));
    expect(with_({ late: 3, absent: 16 }, { late: 6, absent: 3 }).state).toBe('warn');
    expect(with_({ late: 2, absent: 0 }, { late: 1, absent: 0 }).state).toBe('good');
  });

  it('ma’lumot yo‘q bo‘lsa «yaxshi» demaydi', () => {
    const off = areas({
      staff: { cur: { people: 5, attendance: null }, prev: { people: 5, attendance: null } },
      delivery: { cur: { visits: 0, onTime: 0, late: 0 }, prev: { visits: 0, onTime: 0, late: 0 } },
    });
    expect(card('staff', kpi(), off)).toMatchObject({ state: 'none', sentences: [{ key: 'staff.noAttendance' }] });
    expect(card('staff', kpi(), off).metrics.map((m) => m.key)).toEqual(['people']);
    expect(card('delivery', kpi(), off).state).toBe('none');
  });

  it('har muammoning bitta uyi bor', () => {
    expect(areaOfFinding({ checkId: 'ready_idle', area: 'workshop' })).toBe('delivery');
    expect(areaOfFinding({ checkId: 'driver_punctuality', area: 'staff' })).toBe('delivery');
    expect(areaOfFinding({ checkId: 'lapsed_customers', area: 'customers' })).toBe('sales');
    expect(areaOfFinding({ checkId: 'rewash', area: 'quality' })).toBe('workshop');
    const all = [finding('losses', 'losses', 'warning'), finding('lead_response', 'customers', 'warning')];
    expect(buildAreas(kpi(), areas(), all).flatMap((c) => c.findings)).toHaveLength(2);
  });
});

describe('oldingi davr bo‘sh yoki chala', () => {
  const withPrev = (firstActive: number | null, length = 30) => {
    const k = kpi({ ordersCreated: 300 }, { ordersCreated: 20 });
    k.previous.days = Array.from({ length }, (_, i) => ({
      ordersCreated: firstActive != null && i >= firstActive ? 1 : 0,
    })) as InsightsKpi['days'];
    return k;
  };

  it('ish oldingi davrning birinchi uchdan birida boshlangan bo‘lsagina solishtiriladi', () => {
    expect([null, 11, 10, 0].map((n) => canCompare(withPrev(n)))).toEqual([false, false, true, true]);
    // Eski server kunlarni yubormaydi.
    expect(canCompare(kpi())).toBe(true);
  });

  it('asossiz «yaxshi» va soxta o‘sish chiqmaydi', () => {
    const late = areas({
      staff: { cur: { people: 6, attendance: { late: 48, absent: 104 } }, prev: { people: 6, attendance: { late: 1, absent: 0 } } },
    });
    const cards = buildAreas(withPrev(25), late, []);
    expect(cards.map((c) => c.state)).toEqual(['none', 'none', 'none', 'none', 'none', 'none']);
    expect(cards.flatMap((c) => [...c.metrics, ...c.more]).every((m) => m.change?.value.pct == null)).toBe(true);
    expect(cards[0]!.sentences).toEqual([{ key: 'sales.noPrev', params: { cur: 300 } }]);
    // Kechikish umuman yo'q — solishtirmasdan ham yaxshi.
    expect(card('staff', withPrev(25)).state).toBe('good');
    // Ochiq muammo solishtirishga bog'liq emas.
    expect(card('money', withPrev(25), areas(), [finding('debt', 'money', 'critical')]).state).toBe('bad');
  });

  it('bo‘sh korxonada «hammasi joyida» chiqmaydi', () => {
    const none = { requests: 0, contacted: 0, converted: 0, lost: 0, medianFirstContactMin: null };
    const idle = { people: 0, attendance: { late: 0, absent: 0 } };
    const visits = { visits: 0, onTime: 0, late: 0 };
    const k = kpi({ ordersCreated: 0, itemsWashed: 0, revenue: 0, expenses: 0 });
    k.days = [];
    k.previous.days = withPrev(null).previous.days;
    const empty = areas({ leads: { cur: none, prev: none, slowest: null }, staff: { cur: idle, prev: idle }, delivery: { cur: visits, prev: visits } });
    const cards = buildAreas(k, empty, []);
    expect(cards.every((c) => c.state === 'none')).toBe(true);
    expect(cards.find((c) => c.key === 'staff')!.sentences).toEqual([{ key: 'staff.none' }]);
    expect(insightsHeadline(cards, [])).toEqual({ key: 'none' });
    // Ish boshlangan, lekin solishtirishga hali erta.
    expect(insightsHeadline(buildAreas(withPrev(25), areas(), []), [])).toEqual({ key: 'early' });
  });

  it('noldan oshgan kechikish — e’tibor', () => {
    const at = (late: number) =>
      card('staff', kpi(), areas({ staff: { cur: { people: 6, attendance: { late, absent: 0 } }, prev: { people: 6, attendance: { late: 0, absent: 0 } } } })).state;
    expect([at(20), at(2)]).toEqual(['warn', 'good']);
  });
});

describe('pul', () => {
  it('zarar hech qachon «yaxshi» emas, kamaygan bo‘lsa ham', () => {
    expect(card('money', kpi({ revenue: 1_000_000, expenses: 2_000_000 }, { revenue: 1_000_000, expenses: 9_000_000 })).state).toBe('warn');
  });

  it('foyda — tushum, chiqim va kassa kamomadidan («Foyda va zarar» bilan bir xil)', () => {
    const c = card('money', kpi(), areas({ money: { shortage: { cur: 150_000, prev: 0 }, debt: 5 } }));
    expect(c.metrics.find((m) => m.key === 'profit')!.value.n).toBe(11_850_000);
    expect(c.more.map((m) => m.key)).toEqual(['debt', 'shortage']);
  });

  it('foyda kamaysa sababi aytiladi, zarar — alohida', () => {
    expect(card('money', kpi({ expenses: 14_000_000 })).sentences.map((s) => s.key)).toEqual([
      'money.down',
      'money.byExpense',
    ]);
    expect(card('money', kpi({ revenue: 12_000_000 })).sentences.map((s) => s.key)).toEqual([
      'money.down',
      'money.byRevenue',
    ]);
    expect(card('money', kpi({ expenses: 25_000_000 })).sentences[0]).toMatchObject({
      key: 'money.loss',
      params: { amount: { n: 5_000_000 } },
    });
  });

  it('menejerda pul yo‘nalishi yo‘q', () => {
    expect(buildAreas(kpi({ revenue: null, expenses: null }), areas({ money: null }), []).map((c) => c.key)).toEqual([
      'sales',
      'leads',
      'workshop',
      'delivery',
      'staff',
    ]);
  });
});

describe('sahifa xulosasi', () => {
  const head = (f: InsightFinding[], k = kpi({ ordersCreated: 130 })) => insightsHeadline(buildAreas(k, areas(), f), f);

  it('buyurtma va eng og‘ir ikki yo‘nalish; bitta yo‘nalish ikki marta aytilmaydi', () => {
    expect(
      head([
        finding('overdue_open', 'workshop', 'critical'),
        finding('stuck_stage', 'workshop', 'critical'),
        finding('payroll_overdue', 'money', 'critical'),
        finding('lead_response', 'customers', 'warning'),
      ]),
    ).toEqual({ key: 'up', problems: ['overdue_open', 'payroll_overdue'] });
  });

  it('kamaygani muammoda aytilgan bo‘lsa takrorlanmaydi', () => {
    expect(head([finding('sales_trend', 'sales', 'warning')], kpi({ ordersCreated: 60 }))).toEqual({
      key: 'problems',
      problems: ['sales_trend'],
    });
  });

  it('muammo yo‘q', () => {
    expect(head([])).toEqual({ key: 'allGood' });
    expect(head([], kpi({ ordersCreated: 60 }))).toEqual({ key: 'noProblems' });
  });

  it('birinchi navbatda: jiddiysi, ko‘rilmagani oldin, ma’lumot kirmaydi', () => {
    const list = [
      finding('a', 'sales', 'info'),
      finding('b', 'sales', 'warning'),
      finding('c', 'money', 'critical', true),
      finding('d', 'money', 'critical'),
      finding('e', 'staff', 'warning'),
    ];
    expect(firstActions(list).map((f) => f.id)).toEqual(['d', 'c', 'b']);
  });
});
