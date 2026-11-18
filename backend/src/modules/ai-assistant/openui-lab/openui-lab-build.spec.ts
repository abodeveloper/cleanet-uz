import { buildOpenUiLang } from './openui-lab-build';

describe('buildOpenUiLang', () => {
  it('KPI ni SnippetCardBlock bilan chiqaradi (ichma-ich Card emas)', () => {
    const lang = buildOpenUiLang({
      title: 'Bugun',
      note: 'Sinov',
      kpis: [
        { label: 'Tushum', value: '1 000 000 so\'m' },
        { label: 'Buyurtma', value: '12 ta', hint: 'kechagi: 10' },
      ],
      barChart: {
        title: '7 kun',
        labels: ['Du', 'Se'],
        series: [
          { name: 'Tushum', values: [1, 2] },
          { name: 'Buyurtma', values: [3, 4] },
        ],
      },
      pieChart: {
        title: 'Ulush',
        labels: ['A', 'B'],
        values: [60, 40],
      },
      table: {
        title: 'Ro\'yxat',
        columns: ['№', 'Mijoz'],
        rows: [
          ['12', 'Ali'],
          ['15', 'Dilnoza'],
        ],
      },
    });

    expect(lang).toContain('SnippetCardBlock([');
    expect(lang).toContain('SnippetCardItem(');
    expect(lang).toContain('IconText(');
    expect(lang).toContain('BoldText("number"');
    expect(lang).not.toMatch(/=\s*Card\(/);
    expect(lang).toContain('BarChart(');
    expect(lang).toContain('PieChart(');
    expect(lang).toContain('Table([');
    expect(lang).toContain('root = Stack([');
  });

  it('bitta KPI bo\'lsa ham 2-item qilib to\'ldiradi', () => {
    const lang = buildOpenUiLang({
      title: 'Bitta',
      kpis: [{ label: 'Tushum', value: '100' }],
    });
    expect(lang).toContain('SnippetCardBlock([');
    expect(lang.match(/SnippetCardItem\(/g)?.length).toBe(2);
  });

  it('bo\'sh ma\'lumotda ham Stack qaytaradi', () => {
    const lang = buildOpenUiLang({});
    expect(lang).toContain('root = Stack([');
    expect(lang).toContain('TextContent("Xulosa"');
  });
});
