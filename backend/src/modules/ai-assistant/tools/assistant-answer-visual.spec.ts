import type { AssistantChart } from './assistant-charts';
import {
  answerVisual,
  closedRichUiBlock,
  streamWithVisual,
} from './assistant-answer-visual';

const FACTS =
  "Kunlik tushum: 12.11 — 300; 13.11 — 500; jami 800 so'm. Buyurtmalar 18 ta.";
const MODEL_BAR = `root = Stack([c])
c = BarChart(["12.11", "13.11"], [Series("Tushum", [300, 500])])`;
const PIE: AssistantChart = {
  kind: 'pie',
  title: 'Holat',
  unit: 'count',
  points: [
    { label: 'Yuvilmoqda', value: 4 },
    { label: 'Tayyor', value: 7 },
  ],
};
const visual = (over: Partial<Parameters<typeof answerVisual>[0]>) =>
  answerVisual({
    block: MODEL_BAR,
    message: 'tushum qanday?',
    facts: FACTS,
    charts: [],
    chartAsked: false,
    ...over,
  });

describe('javob vizuali', () => {
  it('model blogi tekshiruvdan o‘tadi, server grafigi yopishmaydi', () => {
    const { ui } = visual({ charts: [PIE] });
    expect(ui).toContain('BarChart(');
    expect(ui).not.toContain('PieChart(');
  });

  it('so‘ralgan tur model blogida yo‘q — serverniki qo‘shiladi', () => {
    const { ui } = visual({
      charts: [PIE],
      message: 'doiraviy diagrammada',
      chartAsked: true,
    });
    expect(ui).toContain('BarChart(');
    expect(ui).toContain('PieChart(');
  });

  it('to‘qilgan blok tashlanadi; server grafigi bo‘lsa — o‘sha, bo‘lmasa null', () => {
    const block = MODEL_BAR.replace('300, 500', '301, 777');
    expect(visual({ block }).ui).toBeNull();
    expect(visual({ block }).dropped.length).toBeGreaterThan(0);
    expect(visual({ block, charts: [PIE] }).ui).toContain('PieChart(');
  });

  it('blok yo‘q — yolg‘iz server grafigidan', () => {
    expect(visual({ block: null, charts: [PIE] }).ui).toContain('PieChart(');
    expect(visual({ block: null }).ui).toBeNull();
  });
});

describe('oqimda erta vizual', () => {
  const RAW = `Tushum yaxshi.\n\`\`\`openui\n${MODEL_BAR}\n\`\`\`\nSabab: dam olish kuni.`;
  const feed = (s: { onText: (d: string) => void }, raw: string) => {
    for (let i = 0; i < raw.length; i += 7) s.onText(raw.slice(i, i + 7));
  };
  const target = () => ({
    onText: jest.fn(),
    onReset: jest.fn(),
    onUi: jest.fn(),
  });

  it('faqat yopilgan blok olinadi', () => {
    expect(closedRichUiBlock('```openui\nroot = Stack([')).toBeNull();
    expect(closedRichUiBlock(RAW)).toContain('BarChart(');
  });

  it('blok yopilgach bir marta yuboriladi, matn o‘zgarmay o‘tadi', () => {
    const out = target();
    const visualOf = jest.fn(() => 'UI');
    feed(streamWithVisual(out, visualOf), RAW);
    expect(visualOf).toHaveBeenCalledTimes(1);
    expect(out.onUi).toHaveBeenCalledTimes(1);
    expect(out.onUi).toHaveBeenCalledWith('UI');
    expect(out.onText.mock.calls.map(([d]) => d as string).join('')).toBe(RAW);
  });

  it('reset dan keyin yangi javobning blogi qayta yuboriladi', () => {
    const out = target();
    const s = streamWithVisual(out, () => 'UI');
    feed(s, RAW);
    s.onReset();
    feed(s, RAW);
    expect(out.onReset).toHaveBeenCalledTimes(1);
    expect(out.onUi).toHaveBeenCalledTimes(2);
  });

  it('tekshiruv yiqilsa oqim davom etadi', () => {
    const out = target();
    const s = streamWithVisual(out, () => {
      throw new Error('x');
    });
    expect(() => feed(s, RAW)).not.toThrow();
    expect(out.onUi).not.toHaveBeenCalled();
  });
});
