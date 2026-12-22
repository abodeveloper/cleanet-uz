import { describe, expect, it } from 'vitest';
import { uzLatn } from '@/i18n/locales/uz-latn';
import type { OrderState, WorkshopOrderRow } from './api/operations.api';
import { dayVerdict, inDayTab, orderPartText, orderStateBadge, solveOptions } from './workshop-day';

const t = (key: string, params: Record<string, string | number> = {}) => {
  const text = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], uzLatn);
  expect(typeof text, key).toBe('string');
  return (text as string).replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(params[k] ?? `{{${k}}}`));
};
const row = (due: WorkshopOrderRow['due'], type: OrderState['type'], startBy: string | null = null) =>
  ({ due, state: { type, startBy }, parts: [], solve: null }) as unknown as WorkshopOrderRow;

describe('bugungi yakun', () => {
  it('maketdagi gap; sonlari «Bugun va kechikkan» yorlig‘iga teng', () => {
    const orders = [
      row('overdue', 'overdue'),
      row('today', 'risk'),
      row('today', 'start_by', 'x'),
      row('today', 'start_by', 'x'),
      row('today', 'on_time'),
      row('tomorrow', 'start_by', 'x'),
      row('tomorrow', 'start_today'),
      row('tomorrow', 'start_tomorrow'),
      row('later', 'queued'),
      row(null, 'no_deadline'),
    ];
    expect(dayVerdict(orders, t)).toEqual({
      title: 'Bugun 4 ta buyurtma tayyor bo‘lishi kerak',
      text: '1 tasi ulgurmasligi mumkin, yana 1 tasining muddati o‘tgan. Ertangi 2 ta buyurtmani ham bugun boshlash kerak.',
    });
    expect(orders.filter((o) => inDayTab(o, 'today'))).toHaveLength(4 + 1);
    expect(orders.filter((o) => inDayTab(o, 'tomorrow'))).toHaveLength(3);
    expect(orders.filter((o) => inDayTab(o, 'all'))).toHaveLength(10);
  });

  it('nol hech qayerda yozilmaydi', () => {
    expect(dayVerdict([], t)).toEqual({ title: 'Hozir tsexda buyurtma yo‘q', text: '' });
    expect(dayVerdict([row('today', 'on_time')], t).text).toBe(
      'Muddati o‘tgani yo‘q, hozircha kechikish xavfi ham ko‘rinmayapti.',
    );
    // Vaqti noma'lum yoki kechikayotgan ish bor — «xavf yo'q» deb va'da berilmaydi.
    for (const type of ['in_work', 'queued', 'start_now', 'start_today'] as const) {
      expect(dayVerdict([row('today', 'on_time'), row('today', type)], t).text).toBe('');
    }
    expect(dayVerdict([row('overdue', 'overdue')], t)).toEqual({
      title: 'Bugun tayyor bo‘lishi kerak bo‘lgan buyurtma yo‘q',
      text: '1 ta buyurtmaning muddati o‘tgan.',
    });
    // Ertadan keyingi, lekin uzoq quriydigani ham bugun boshlanadi.
    const later = dayVerdict([row('tomorrow', 'start_now'), row('later', 'start_today'), row('later', 'risk')], t);
    expect(later.text).toBe(
      'Keyingi kunlardagi 1 ta buyurtma ulgurmasligi mumkin. Keyingi kunlardagi 2 ta buyurtmani ham bugun boshlash kerak.',
    );
  });
});

it('holat belgisi: ertangi buyurtmada «bugun» aytiladi', () => {
  const time = () => '16:00';
  expect(orderStateBadge(row('today', 'start_by', 'x'), time, t)).toEqual({ text: '16:00 gacha boshlansin', tone: 'warning' });
  expect(orderStateBadge(row('tomorrow', 'start_by', 'x'), time, t).text).toBe('Bugun 16:00 gacha boshlansin');
  expect(orderStateBadge(row('overdue', 'overdue'), time, t).tone).toBe('danger');
  for (const type of ['start_now', 'start_today', 'start_tomorrow', 'on_time', 'in_work', 'queued', 'not_accepted', 'no_deadline'] as const) {
    expect(orderStateBadge(row('today', type), time, t).text).not.toContain('{{');
  }
});

it('buyum hozir qayerda', () => {
  const format = { status: () => 'Qabul kutilmoqda', when: () => '17:20' };
  const part = (state: WorkshopOrderRow['parts'][number]['state']) =>
    orderPartText({ lineId: 'l', kindName: 'Parda', itemKind: null, count: 2, state }, format, t);
  const step = { type: 'step', step: 'drying', workName: null, started: false, late: false, dryUntil: null } as const;
  expect(part({ type: 'ready', place: 'A2' })).toBe('2 ta parda tayyor, javonda A2');
  expect(part({ type: 'ready', place: null })).toBe('2 ta parda tayyor');
  expect(part(step)).toBe('2 ta parda qurimoqda');
  expect(part({ ...step, dryUntil: 'x' })).toBe('2 ta parda qurimoqda, 17:20 gacha');
  expect(part({ ...step, step: 'after_work', workName: 'Dazmol' })).toBe('2 ta parda dazmol kutyapti');
  expect(part({ type: 'status', status: 'pending_intake' })).toBe('2 ta parda qabul kutilmoqda');
});

describe('«Yechim tanlash»: kim nima qila oladi', () => {
  const order = (solve: WorkshopOrderRow['solve']) => ({ ...row('today', 'risk'), solve });
  const all = { canSplit: true, byDelivery: false, notBefore: null, toStart: [{} as never] };
  const owner = { office: true, owner: true };

  it('tayinlash faqat rahbarda, ruxsatsiz menejerda oyna yo‘q', () => {
    expect(solveOptions(order(all), owner)).toEqual({ split: true, time: true, assign: true });
    expect(solveOptions(order(all), { office: true, owner: false })).toEqual({ split: true, time: true, assign: false });
    expect(solveOptions(order(all), { office: false, owner: false })).toBeNull();
    expect(solveOptions(order(null), owner)).toBeNull();
  });

  it('muddat yetkazish vaqtidan bo‘lsa kunni surish taklif qilinmaydi', () => {
    expect(solveOptions(order({ ...all, byDelivery: true }), owner)?.time).toBe(false);
    expect(solveOptions(order({ canSplit: false, byDelivery: true, notBefore: null, toStart: [] }), owner)).toBeNull();
  });
});
