import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createParser } from '@openuidev/react-lang';
import { RICH_UI_COMPONENT_NAMES, richUiLibrary } from './library';
import { richUiPending, withoutRichUiBlock } from '@/modules/ai-assistant/smooth-text';

const backend = (f: string) =>
  readFileSync(resolve(__dirname, '../../../../../backend/src/modules/ai-assistant/tools', f), 'utf8');

describe('vizual blok — server va ekran bir tilda', () => {
  it('komponent ro‘yxati server prompti bilan bir xil', () => {
    const prompt = backend('assistant-rich-ui-prompt.ts');
    const list = /RICH_UI_COMPONENTS = \[([\s\S]*?)\]/.exec(prompt)?.[1] ?? '';
    const names = [...list.matchAll(/'(\w+)'/g)].map((m) => m[1]);
    expect(names).toEqual([...RICH_UI_COMPONENT_NAMES]);
    // Server tekshiruvi ham har komponentni taniydi.
    const check = backend('assistant-rich-ui.ts');
    for (const n of RICH_UI_COMPONENT_NAMES) {
      if (n === 'Series' || n === 'Col') continue;
      expect(check).toContain(`'${n}'`);
    }
  });

  it('server chiqaradigan shakl rasmiy parserdan xatosiz o‘tadi', () => {
    const ui = [
      'root = Stack([e1, e2, e3, e4])',
      'e1 = Kpis([Kpi("Tushum", "2 450 000 so\'m", "", "money", "good"), Kpi("Buyurtmalar", "18 ta", "", "orders", "neutral")])',
      'e2 = BarChart("Kunlar", ["12.11", "13.11"], [Series("Buyurtma", [3, 0])], "count")',
      'e3 = PieChart("Xizmatlar", ["Gilam", "Ko‘rpa"], [12, 4], "count")',
      'e4 = Table("Kechikkanlar", [Col("Buyurtma", ["№ 2", "№ 9"]), Col("Mijoz", ["Ali", "Vali"])])',
    ].join('\n');
    const parser = createParser(richUiLibrary.toJSONSchema(), richUiLibrary.root);
    const res = parser.parse(ui);
    expect(res.meta.errors.filter((e) => !('severity' in e) || e.severity !== 'warning')).toEqual([]);
    expect(res.root?.typeName).toBe('Stack');
  });

  it('oqimda blok yashiriladi va joy egallovchi chiqadi', () => {
    expect(withoutRichUiBlock('Xulosa.\n```openui\nroot = Stack([a])\n```\nSabab.')).toBe('Xulosa.\n\nSabab.');
    const partial = 'Xulosa.\n```openui\nroot = Stack([';
    expect(withoutRichUiBlock(partial)).toBe('Xulosa.');
    expect(richUiPending(partial)).toBe(true);
    expect(withoutRichUiBlock('Xulosa.\n``')).toBe('Xulosa.\n');
    expect(withoutRichUiBlock('kod `pending`')).toBe('kod `pending`');
  });
});
