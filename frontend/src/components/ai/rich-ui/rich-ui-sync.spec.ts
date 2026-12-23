import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createParser } from '@openuidev/react-lang';
import { RICH_UI_EXCLUDED, richUiAllowed, richUiLibrary } from './catalog';
import { renderCatalogFile } from './catalog-file';
import { liveRichUi, richUiBreak, withoutRichUiBlock } from '@/modules/ai-assistant/smooth-text';

const backendFile = resolve(
  __dirname,
  '../../../../../backend/src/modules/ai-assistant/tools/assistant-rich-ui-catalog.generated.ts',
);

describe('vizual blok — OpenUI katalogi', () => {
  it('backenddagi katalog kutubxonadan yangi yaratilgan (npm run gen:rich-ui)', () => {
    expect(readFileSync(backendFile, 'utf8')).toBe(renderCatalogFile());
  });

  it('OpenUI komponentlarining hammasi — faqat sababi yozilgan istisnolardan tashqari', () => {
    const all = Object.keys(
      (richUiLibrary as unknown as { components: Record<string, unknown> }).components,
    );
    expect(richUiAllowed().length + RICH_UI_EXCLUDED.length).toBe(all.length);
    for (const n of ['BarChart', 'AreaChart', 'PieChart', 'RadarChart', 'OverviewCardBlock', 'Tabs', 'Steps', 'Form', 'Table']) {
      expect(richUiAllowed()).toContain(n);
    }
  });

  it('server chiqaradigan shakl rasmiy parserdan xatosiz o‘tadi', () => {
    const ui = [
      'root = Stack([e1, e2, e3, e4, e5])',
      'e1 = OverviewCardBlock([OverviewCardItem("t", IconText(Icon("wallet"), "success", "m", "Tushum"), MetricIndicatorInline("2 450 000 so‘m", "o‘tgan haftaga", {direction: "up", value: 12})), OverviewCardItem("b", IconText(Icon("package"), "info", "m", "Buyurtmalar"), MetricIndicatorInline("18 ta"))])',
      'e2 = Card([CardHeader("Kunlik yangi buyurtmalar"), BarChart(["11.11", "12.11"], [Series("Buyurtmalar", [3, 0])])])',
      'e3 = Card([CardHeader("Chiqim"), PieChart(["Ijara", "Kommunal"], [500, 200], "donut")])',
      'e4 = Table([Col("Buyurtma", ["№ 2", "№ 9"]), Col("Mijoz", ["Ali", "Vali"])])',
      'e5 = Buttons([Button("Kechikkanlarni ko‘rsat", @ToAssistant("Kechikkan buyurtmalar")), Button("Buyurtmalar", @OpenUrl("/orders"))])',
    ].join('\n');
    const parser = createParser(richUiLibrary.toJSONSchema(), richUiLibrary.root);
    const res = parser.parse(ui);
    const errors = res.meta.errors.filter((e) => !('severity' in e) || e.severity !== 'warning');
    expect(errors).toEqual([]);
    expect(res.root?.typeName).toBe('Stack');
  });

  it('oqimda blok yashiriladi va joy egallovchi chiqadi', () => {
    expect(withoutRichUiBlock('Xulosa.\n```openui\nroot = Stack([a])\n```\nSabab.')).toBe('Xulosa.\n\nSabab.');
    const partial = 'Xulosa.\n```openui\nroot = Stack([';
    expect(withoutRichUiBlock(partial)).toBe('Xulosa.');
    expect(liveRichUi(partial)?.at).toBe('Xulosa.'.length);
    expect(withoutRichUiBlock('kod `pending`')).toBe('kod `pending`');
  });

  it('blok so‘z yoki gap o‘rtasiga tushmaydi — qator oxiriga suriladi', () => {
    const text = 'Taqsimot (jami 13 buyurtma):\n\n- 6 tasi bekor.';
    expect(richUiBreak(text, 17)).toBe(text.indexOf('\n'));
    expect(richUiBreak(text, text.indexOf('\n'))).toBe(text.indexOf('\n'));
    expect(richUiBreak('Bir qator', 3)).toBe('Bir qator'.length);
    expect(richUiBreak(text, undefined)).toBe(text.length);
  });

  it('mavzu: OpenUI `foreground`/`background` — SIRT rangi, matn rangi emas', () => {
    const theme = readFileSync(resolve(__dirname, 'theme.ts'), 'utf8');
    // Matn rangi sirtga qo'yilsa tooltip, karusel, sana tanlagich qop-qora chiqadi.
    expect(theme).not.toMatch(/\b(foreground|background|popoverBackground):\s*'var\(--color-(foreground|muted-foreground)\)'/);
    expect(theme.match(/\bforeground: 'var\(--color-card\)'/g)).toHaveLength(2);
  });

  it('OpenUI qotirgan matn tilga moslanadi', async () => {
    const { localizeOpenUiText } = await import('./localize-text');
    const uz = { selectDate: 'Sanani tanlang', decimalComma: true };
    expect(localizeOpenUiText('Select a date', uz)).toBe('Sanani tanlang');
    expect(localizeOpenUiText('46.2%', uz)).toBe('46,2%');
    expect(localizeOpenUiText('12.11', uz)).toBe('12.11');
    expect(localizeOpenUiText('46.2%', { ...uz, decimalComma: false })).toBe('46.2%');
  });
});
