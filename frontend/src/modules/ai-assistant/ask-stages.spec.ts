import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dataStageKey, pushStage, stageKey } from './ask-stages';
import { splitEvents } from './ask-stream';

const LOCALES = ['uz-latn', 'uz-cyrl', 'ru', 'en'];
const KEYS = [
  'understanding',
  'data',
  'analysis',
  'orders',
  'customers',
  'money',
  'staff',
  'logistics',
  'drilldown',
  'action',
  'writing',
  'writingAnalysis',
];

describe('AI javob bosqichlari', () => {
  it('tahlil boshqa tool yonida ham «tahlil» deyiladi', () => {
    expect(dataStageKey(['order_lookup', 'business_health'])).toBe('analysis');
  });

  it('bitta sohadagi tool — o‘sha soha, aralash yoki noma’lum — umumiy', () => {
    expect(dataStageKey(['order_lookup', 'pending_orders'])).toBe('orders');
    expect(dataStageKey(['order_lookup', 'debtors_top'])).toBe('data');
    expect(dataStageKey(['yangi_tool'])).toBe('data');
    expect(dataStageKey([])).toBe('data');
  });

  it('javob yozish tahlilda alohida yozuv', () => {
    expect(stageKey({ stage: 'writing', analysis: true })).toBe('writingAnalysis');
    expect(stageKey({ stage: 'writing', analysis: false })).toBe('writing');
  });

  it('ketma-ket bir xil bosqich takrorlanmaydi', () => {
    let list = pushStage([], { stage: 'understanding' });
    list = pushStage(list, { stage: 'drilldown', tools: ['problem_orders'] });
    list = pushStage(list, { stage: 'drilldown', tools: ['rewash_breakdown'] });
    list = pushStage(list, { stage: 'writing', analysis: false });
    expect(list).toEqual(['understanding', 'drilldown', 'writing']);
  });

  it('«yozyapman» dan keyin yana ma’lumot olinsa — o‘sha qator almashadi', () => {
    let list = pushStage([], { stage: 'understanding' });
    list = pushStage(list, { stage: 'data', tools: ['business_health'] });
    list = pushStage(list, { stage: 'writing', analysis: true });
    list = pushStage(list, { stage: 'drilldown', tools: ['problem_orders'] });
    list = pushStage(list, { stage: 'writing', analysis: true });
    expect(list).toEqual(['understanding', 'analysis', 'drilldown', 'writingAnalysis']);
  });

  it('har bosqich yozuvi to‘rt tilda bor', () => {
    for (const locale of LOCALES) {
      const src = readFileSync(
        resolve(__dirname, `../../i18n/locales/${locale}.ts`),
        'utf8',
      );
      const block = src.match(/\n {4}stages: \{\n([\s\S]*?)\n {4}\},/);
      expect(block, locale).not.toBeNull();
      for (const key of KEYS) {
        expect(block![1], `${locale}: ${key}`).toMatch(
          new RegExp(`\\n? {6}${key}: '`),
        );
      }
    }
  });
});

describe('oqim qatorlari', () => {
  it('to‘liq hodisalar o‘qiladi, chala qism keyingi bo‘lakka qoladi', () => {
    const { events, rest } = splitEvents(
      'data: {"type":"stage","stage":"understanding"}\n\ndata: {"type":"res',
    );
    expect(events).toEqual([{ type: 'stage', stage: 'understanding' }]);
    expect(rest).toBe('data: {"type":"res');
  });

  it('buzilgan qator tashlanadi', () => {
    const { events } = splitEvents('data: {buzuq\n\ndata: {"type":"stage","stage":"action"}\n\n');
    expect(events).toEqual([{ type: 'stage', stage: 'action' }]);
  });
});
