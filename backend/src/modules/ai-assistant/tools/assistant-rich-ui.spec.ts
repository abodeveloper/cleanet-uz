import {
  checkRichUi,
  extractRichUi,
  mergeServerCharts,
  RICH_UI_SENTINEL,
  takeSentinel,
} from './assistant-rich-ui';
import { RICH_UI_ALLOWED } from './assistant-rich-ui-catalog.generated';

const FACTS = `### kpi_trend
Tushum: 2 450 000 so'm, buyurtmalar 18 ta, qayta yuvish 2 ta, o'tgan haftaga +12%.
[Grafik ma'lumoti — «Kunlik yangi buyurtmalar»: 12.11 — 3; 13.11 — 0; 14.11 — 5]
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

  it('katalog OpenUI komponentlarining hammasini qamraydi (rasmli va $holatlilardan tashqari)', () => {
    for (const n of ['OverviewCardBlock', 'AreaChart', 'RadarChart', 'Tabs', 'Accordion', 'Steps', 'Form', 'EntityList', 'Callout', 'Tag']) {
      expect(RICH_UI_ALLOWED).toContain(n);
    }
    for (const n of ['Image', 'ImageGallery', 'Modal', 'EditableTable']) {
      expect(RICH_UI_ALLOWED).not.toContain(n);
    }
  });

  it('KPI kartalari: asosli raqam o‘tadi, to‘qilgani — karta tashlanadi', () => {
    const r = checkRichUi(
      `root = Stack([k])
k = OverviewCardBlock([a, b])
a = OverviewCardItem("t", IconText(Icon("wallet"), "success", "m", "Tushum"), MetricIndicatorInline("2 450 000 so'm", "o‘tgan haftaga", {direction: "up", value: 12}))
b = OverviewCardItem("o", IconText(Icon("package"), "info", "m", "O‘rtacha chek"), MetricIndicatorInline("136 111 so'm"))`,
      FACTS,
    );
    expect(r.ui).toContain('2 450 000 so‘m');
    expect(r.ui).toContain('direction: "up"');
    expect(r.ui).not.toContain('136 111');
  });

  it('ma’lumot komponentida kichik son ham asosli bo‘lishi shart', () => {
    const r = checkRichUi(
      'root = Stack([SnippetCardBlock([SnippetCardItem("k", IconText(Icon("clock"), "warning", "m", "Kechikkan"), BoldText("number", "4 ta"))])])',
      FACTS,
    );
    expect(r.ui).toBeNull();
  });

  it('grafik: bitta to‘qilgan qiymat — grafik tashlanadi; hammasi nol — chizilmaydi', () => {
    const ok = checkRichUi(
      'root = Stack([c])\nc = Card([CardHeader("Kunlar"), BarChart(["12.11", "13.11", "14.11"], [Series("Buyurtma", [3, 0, 5])])])',
      FACTS,
    );
    expect(ok.ui).toContain('BarChart(');
    expect(ok.hasChart).toBe(true);
    const bad = checkRichUi(
      'root = Stack([BarChart(["12.11", "13.11", "14.11"], [Series("Buyurtma", [3, 17, 5])])])',
      FACTS,
    );
    expect(bad.ui).toBeNull();
    const zero = checkRichUi('root = Stack([PieChart(["A", "B"], [0, 0], "donut")])', FACTS);
    expect(zero.ui).toBeNull();
  });

  it('jadvalda kaliti ma’lumotda yo‘q qator tashlanadi (to‘qilgan ism)', () => {
    const r = checkRichUi(
      `root = Stack([t])
t = Table([Col("Buyurtma", ["#2", "#9", "#1042"]), Col("Mijoz", ["Sardor Rahimov", "Abbos Ibragimov", "Yunusobod mehmonxonasi"]), Col("Kechikish", ["11 kun", "9 kun", "2 kun"])])`,
      FACTS,
    );
    expect(r.ui).toContain('№ 2');
    expect(r.ui).toContain('Abbos Ibragimov');
    expect(r.ui).not.toContain('1042');
    expect(r.ui).not.toContain('Yunusobod');
  });

  it('qadamlar va forma: kichik son va forma sozlamasi o‘tadi', () => {
    const r = checkRichUi(
      `root = Stack([s, f])
s = Steps([StepsItem("1-qadam", "Mijozlar sahifasini oching"), StepsItem("2-qadam", "Saqlang")])
f = Form("mijoz", Buttons([Button("Yuborish", @ToAssistant("Mijozni qo‘sh"))]), [FormControl("Ism", Input("ism", "Ali", "text", {required: true, minLength: 2, maxLength: 120}))])`,
      FACTS,
    );
    expect(r.ui).toContain('Steps(');
    expect(r.ui).toContain('maxLength: 120');
    expect(r.ui).toContain('@ToAssistant(');
  });

  it('noma’lum komponent, tashqi havola, $holat va funksiya — o‘tmaydi, yiqilmaydi', () => {
    expect(checkRichUi('root = Stack([Html("<script>")])', FACTS).ui).toBeNull();
    expect(checkRichUi('root = Stack([Button("Ochish", @OpenUrl("https://evil.example"))])', FACTS).ui).toBeNull();
    expect(checkRichUi('root = Stack([Button("Ochish", @OpenUrl("/orders"))])', FACTS).ui).toContain('@OpenUrl("/orders")');
    expect(checkRichUi('root = Stack([TextContent("" + @Count(data.rows))])', FACTS).ui).toBeNull();
    expect(checkRichUi('root = Stack([Kpis([', FACTS).ui).toBeNull();
    expect(checkRichUi('', FACTS).ui).toBeNull();
  });

  it('server grafigi blok oxiriga qo‘shiladi yoki o‘zi blok bo‘ladi', () => {
    const chart = {
      kind: 'pie' as const,
      title: 'Chiqim',
      unit: 'som' as const,
      points: [
        { label: 'Ijara', value: 500 },
        { label: 'Kommunal', value: 200 },
      ],
    };
    expect(mergeServerCharts(null, [chart])).toBe(
      'root = Stack([c1])\nc1 = Card([CardHeader("Chiqim"), PieChart(["Ijara", "Kommunal"], [500, 200], "donut")])',
    );
    const both = mergeServerCharts('root = Stack([e1])\ne1 = TextContent("A")', [chart]);
    expect(both?.split('\n')[0]).toBe('root = Stack([e1, c1])');
  });

  it('radar: so‘m va dona aralash (shkala buzilgan) — chizilmaydi', () => {
    const facts = 'Tushum 0, chiqim 6 372 700, buyurtma 13, bekor 52%';
    const mixed = checkRichUi(
      'root = Stack([RadarChart(["Tushum", "Chiqim", "Buyurtma", "Bekor %"], [Series("Joriy", [0, 6372700, 13, 52])])])',
      facts,
    );
    expect(mixed.ui).toBeNull();
    const ok = checkRichUi(
      'root = Stack([RadarChart(["Buyurtma", "Bekor %", "Yopilgan"], [Series("Joriy", [13, 52, 6])])])',
      'buyurtma 13, bekor 52%, yopilgan 6',
    );
    expect(ok.ui).toContain('RadarChart(');
  });

  it('id tushirib qoldirilgan karta — id o‘zi qo‘yiladi (argumentlar siljimaydi)', () => {
    const r = checkRichUi(
      'root = Stack([OverviewCardBlock([OverviewCardItem(IconText(Icon("package"), "info", "sm", "Buyurtmalar"), MetricIndicatorInline("18 ta"))])])',
      FACTS,
    );
    expect(r.ui).toContain('OverviewCardItem("ka", IconText(');
  });
});
