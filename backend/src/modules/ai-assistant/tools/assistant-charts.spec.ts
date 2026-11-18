import { percentComma } from './assistant-answer-codes';
import type { BusinessDay } from '../analytics/business-stats-rules';
import {
  dropPhantomChartLines,
  pickServerCharts,
  requestedChartKind,
  statusPieChart,
  servicesChart,
  staffChart,
  trendChart,
} from './assistant-charts';

const day = (d: string, revenue: number, orders: number) =>
  ({ day: d, revenue, ordersCreated: orders }) as BusinessDay;

describe('javob grafigi', () => {
  it('trend: rahbarga tushum, menejerga buyurtmalar; 3 kundan kam — yo‘q', () => {
    const days = [
      day('2026-11-12', 100, 2),
      day('2026-11-13', 200, 3),
      day('2026-11-14', 150, 1),
    ];
    expect(trendChart(days, true)).toMatchObject({
      kind: 'line',
      unit: 'som',
      points: [
        { label: '12.11', value: 100 },
        { label: '13.11', value: 200 },
        { label: '14.11', value: 150 },
      ],
    });
    expect(trendChart(days, false)?.points.map((p) => p.value)).toEqual([
      2, 3, 1,
    ]);
    expect(trendChart(days.slice(0, 2), true)).toBeNull();
  });

  it('trend: tushum nol bo‘lsa — buyurtmalar, hammasi nol — grafik yo‘q', () => {
    const noMoney = [
      day('2026-11-12', 0, 2),
      day('2026-11-13', 0, 0),
      day('2026-11-14', 0, 1),
    ];
    expect(trendChart(noMoney, true)).toMatchObject({
      unit: 'count',
      title: 'Kunlik yangi buyurtmalar',
    });
    const empty = noMoney.map((d) => ({ ...d, ordersCreated: 0 }));
    expect(trendChart(empty, true)).toBeNull();
  });

  it('xizmatlar: katta tushum oldin, nol tashlanadi, bitta bo‘lsa — yo‘q', () => {
    expect(
      servicesChart([
        { name: 'Ko‘rpa', revenue: '50000.00' },
        { name: 'Gilam', revenue: '300000.00' },
        { name: 'Parda', revenue: '0' },
      ])?.points,
    ).toEqual([
      { label: 'Gilam', value: 300000 },
      { label: 'Ko‘rpa', value: 50000 },
    ]);
    expect(servicesChart([{ name: 'Gilam', revenue: 10 }])).toBeNull();
  });

  it('xodimlar: ko‘p ishlagan oldin', () => {
    expect(
      staffChart([
        { workerName: 'Umid', workCount: '2.00' },
        { workerName: 'Bekzod', workCount: '5.00' },
      ])?.points.map((p) => p.label),
    ).toEqual(['Bekzod', 'Umid']);
  });
});

describe('dropPhantomChartLines', () => {
  const text =
    'Gilam yuvish — 3 ta buyum.\n- Boshqa xizmatlar yo‘q\n- Grafik pastda: oxirgi 30 kunlik xizmatlar kesimi.\nBatafsil **Xizmatlar hisoboti** da.';

  it('grafik yo‘q bo‘lsa «Grafik pastda» qatori olib tashlanadi', () => {
    const out = dropPhantomChartLines(text, false);
    expect(out).not.toMatch(/Grafik pastda/);
    expect(out).toContain('Boshqa xizmatlar yo‘q');
    expect(out).toContain('Xizmatlar hisoboti');
  });

  it('grafik bor bo‘lsa matn o‘zgarmaydi', () => {
    expect(dropPhantomChartLines(text, true)).toBe(text);
  });

  it('grafik haqida joy aytilmagan gapga tegilmaydi', () => {
    const t = 'Grafik kerak bo‘lsa «grafik chiz» deb yozing.';
    expect(dropPhantomChartLines(t, false)).toBe(t);
  });
});

describe('so‘ralgan grafik turi', () => {
  const line = { kind: 'line' as const, title: 'T', unit: 'count' as const, points: [] };
  const pie = { kind: 'pie' as const, title: 'P', unit: 'count' as const, points: [] };
  it('«pie chartda» — faqat doiraviy, trend chiqmaydi', () => {
    expect(requestedChartKind('buyurtmalar holati bo‘yicha taqsimot pie chartda')).toBe('pie');
    expect(pickServerCharts([line, pie], 'pie chartda ko‘rsat')).toEqual([pie]);
    expect(pickServerCharts([line], 'doiraviy diagramma')).toEqual([]);
  });
  it('tur aytilmasa — hammasi', () => {
    expect(pickServerCharts([line, pie], 'grafik bilan ko‘rsat')).toEqual([line, pie]);
  });
  it('holat bo‘yicha ulush', () => {
    const c = statusPieChart(
      [{ status: 'queued', count: 3 }, { status: 'completed', count: '5' }, { status: 'washing', count: 0 }],
      (s) => ({ queued: 'yuvish navbatida', completed: 'yetkazildi' })[s] ?? s,
    );
    expect(c?.points).toEqual([
      { label: 'Yetkazildi', value: 5 },
      { label: 'Yuvish navbatida', value: 3 },
    ]);
  });
});

describe('foiz verguli', () => {
  it('o‘zbekcha matnda 46.2% → 46,2%, sana tegilmaydi', () => {
    expect(percentComma('Bekor 46.2% (12.11 dan)', 'uz-latn')).toBe('Bekor 46,2% (12.11 dan)');
    expect(percentComma('46.2%', 'en')).toBe('46.2%');
  });
});
