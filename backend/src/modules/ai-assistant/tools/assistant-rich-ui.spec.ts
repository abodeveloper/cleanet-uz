import {
  checkRichUi,
  extractRichUi,
  mergeServerCharts,
  RICH_UI_SENTINEL,
  takeSentinel,
} from './assistant-rich-ui';

const FACTS = `### kpi_trend
Tushum: 2 450 000 so'm, buyurtmalar 18 ta, qayta yuvish 2 ta.
Kunlar: 12.11 — 3, 13.11 — 0, 14.11 — 5.
### problem_orders
#2 Sardor Rahimov — 11 kun kechikkan; #9 Abbos Ibragimov — 9 kun.`;

describe('vizual blok (OpenUI Lang)', () => {
  it('blok matndan ajraladi va joyi qoladi', () => {
    const { text, block } = extractRichUi(
      'Bugun yaxshi.\n```openui\nroot = Stack([a])\n```\nBatafsil pastda.',
    );
    expect(block).toContain('root = Stack');
    expect(text).toContain(RICH_UI_SENTINEL);
    const { text: clean, uiAt } = takeSentinel(text);
    expect(clean).toBe('Bugun yaxshi.\n\nBatafsil pastda.');
    expect(uiAt).toBe('Bugun yaxshi.'.length);
  });

  it('ma’lumotdagi raqamli KPI qabul qilinadi, to‘qilgani tashlanadi', () => {
    const r = checkRichUi(
      `root = Stack([k])
k = Kpis([a, b, c])
a = Kpi("Tushum", "2 450 000 so'm", "", "money", "good")
b = Kpi("Buyurtmalar", "18 ta")
c = Kpi("O'rtacha chek", "136 111 so'm")`,
      FACTS,
    );
    expect(r.ui).toContain('2 450 000');
    expect(r.ui).toContain('18 ta');
    expect(r.ui).not.toContain('136 111');
    expect(r.dropped.join()).toMatch(/O'rtacha chek/);
  });

  it('kichik son ham ma’lumotda bo‘lishi shart (KPI — dalil)', () => {
    const r = checkRichUi('root = Stack([Kpis([Kpi("Kechikkan", "4 ta")])])', FACTS);
    expect(r.ui).toBeNull();
  });

  it('grafikda bitta to‘qilgan qiymat — butun seriya tashlanadi', () => {
    const ok = checkRichUi(
      'root = Stack([c])\nc = BarChart("Kunlar", ["12.11", "13.11", "14.11"], [Series("Buyurtma", [3, 0, 5])], "count")',
      FACTS,
    );
    expect(ok.ui).toContain('BarChart');
    expect(ok.hasChart).toBe(true);
    const bad = checkRichUi(
      'root = Stack([c])\nc = BarChart("Kunlar", ["12.11", "13.11", "14.11"], [Series("Buyurtma", [3, 12, 5])])',
      FACTS,
    );
    expect(bad.ui).toBeNull();
  });

  it('jadvalda kaliti ma’lumotda yo‘q qator tashlanadi (to‘qilgan ism)', () => {
    const r = checkRichUi(
      `root = Stack([t])
t = Table("Kechikkanlar", [Col("Buyurtma", ["#2", "#9", "#1042"]), Col("Mijoz", ["Sardor Rahimov", "Abbos Ibragimov", "Yunusobod mehmonxonasi"]), Col("Kechikish", ["11 kun", "9 kun", "2 kun"])])`,
      FACTS,
    );
    expect(r.ui).toContain('№ 2');
    expect(r.ui).toContain('Abbos Ibragimov');
    expect(r.ui).not.toContain('1042');
    expect(r.ui).not.toContain('Yunusobod');
  });

  it('noma’lum komponent va buzuq blok — natija yo‘q, yiqilmaydi', () => {
    expect(checkRichUi('root = Stack([Html("<script>")])', FACTS).ui).toBeNull();
    expect(checkRichUi('root = Stack([Kpis([', FACTS).ui).toBeNull();
    expect(checkRichUi('', FACTS).ui).toBeNull();
  });
});

describe('vizual blok — ko‘rinish', () => {
  it('takroriy element chiqmaydi, yolg‘iz Kpi qatorga o‘raladi', () => {
    const r = checkRichUi(
      `root = Stack([k, c])
k = Kpis([a, c])
a = Kpi("Tushum", "2 450 000 so'm")
c = Kpi("Buyurtmalar", "18 ta")`,
      FACTS,
    );
    expect(r.ui?.match(/Buyurtmalar/g)).toHaveLength(1);
    expect(checkRichUi('root = Stack([Kpi("Buyurtmalar", "18 ta")])', FACTS).ui).toContain('Kpis([Kpi(');
  });

  it('tutuq belgisi va foiz verguli', () => {
    const r = checkRichUi('root = Stack([Kpis([Kpi("Bekor", "46.2%"), Kpi("Tushum", "2 450 000 so\'m")])])', `${FACTS} 46,2%`);
    expect(r.ui).toContain('46,2%');
    expect(r.ui).toContain('so‘m');
  });
});

describe('vizual blok — tuzilma', () => {
  it('Kpis ichidagi grafik alohida blokka chiqadi', () => {
    const r = checkRichUi(
      `root = Stack([k])
k = Kpis([a, c])
a = Kpi("Buyurtmalar", "18 ta")
c = BarChart("Kunlar", ["12.11", "13.11", "14.11"], [Series("Buyurtma", [3, 0, 5])], "count")`,
      FACTS,
    );
    expect(r.ui).toMatch(/e1 = Kpis\(\[Kpi\("Buyurtmalar"/);
    expect(r.ui).toMatch(/e2 = BarChart\(/);
    expect(r.hasChart).toBe(true);
  });
});

describe('vizual blok — grafik manbasi', () => {
  it('hamma qiymati nol — grafik yo‘q', () => {
    expect(
      checkRichUi('root = Stack([c])\nc = BarChart("K", ["12.11", "13.11"], [Series("B", [0, 0])])', FACTS).ui,
    ).toBeNull();
  });
  it('server grafigi blok oxiriga qo‘shiladi yoki o‘zi blok bo‘ladi', () => {
    const chart = { kind: 'pie' as const, title: 'Chiqim', unit: 'som' as const, points: [{ label: 'Ijara', value: 500 }, { label: 'Kommunal', value: 200 }] };
    const only = mergeServerCharts(null, [chart]);
    expect(only).toBe('root = Stack([c1])\nc1 = PieChart("Chiqim", ["Ijara", "Kommunal"], [500, 200], "som")');
    const both = mergeServerCharts('root = Stack([e1])\ne1 = Kpis([Kpi("A", "1")])', [chart]);
    expect(both?.split('\n')[0]).toBe('root = Stack([e1, c1])');
  });
});
