import { describe, expect, it } from 'vitest';
import type { MyWorkshopItem, MyWorkshopLine } from '@/modules/operations';
import { lineTiles, lineWarnings, orderTiles } from './worker-home';

const t = (key: string, params?: Record<string, string | number>) => (params ? `${key} ${Object.values(params).join(' ')}` : key);
const line = (over: Partial<MyWorkshopLine> = {}): MyWorkshopLine => ({
  id: 'rotor',
  name: 'Rotor',
  mine: ['wash_queue'],
  steps: { before_work: 0, wash_queue: 11, washing: 2, drying: 8, after_work: 0, pack_queue: 4, packaging: 1 },
  oldest: { wash_queue: 300 },
  late: { wash_queue: 3 },
  drying: { soon: 0, nextMinutes: null },
  doneToday: { wash: 6, pack: 4 },
  hasWork: false,
  works: [],
  waiting: [],
  ...over,
});
const item = (id: string, over: Partial<MyWorkshopItem> = {}): MyWorkshopItem => ({
  itemId: id,
  kindName: 'Gilam',
  itemKind: 'carpet',
  ready: false,
  status: 'queued',
  step: 'wash_queue',
  workName: null,
  started: false,
  mine: null,
  ...over,
});

describe('bo‘lim kataklari', () => {
  it('faqat o‘z ishi belgilanadi va navbatga olib boradi', () => {
    const tiles = lineTiles(line(), t);
    expect(tiles.map((x) => [x.key, x.count])).toEqual([
      ['washQueue', 11],
      ['washing', 2],
      ['drying', 8],
      ['packQueue', 4],
      ['packaging', 1],
      ['ready', 4],
    ]);
    expect(tiles.filter((x) => x.mine).map((x) => x.key)).toEqual(['washQueue']);
    expect(tiles.filter((x) => x.to).map((x) => x.to)).toEqual(['/workshop/line/rotor/wash?tab=queued']);
    expect(tiles.filter((x) => x.late).map((x) => x.key)).toEqual(['washQueue']);
  });

  it('qo‘shimcha ish bitta bo‘lsa o‘z nomi bilan chiqadi', () => {
    const works = [{ name: 'Dazmol', stepKey: 'work:dazmol' }];
    const extra = lineTiles(line({ hasWork: true, works, mine: ['after_work'] }), t).find((x) => x.key === 'extra');
    expect(extra).toMatchObject({ label: 'Dazmol', mine: true, to: '/workshop/line/rotor/work%3Adazmol' });
  });
});

describe('uzoq kutayotganlar', () => {
  it('bitta ish — bitta gap, turlari ko‘p bo‘lsa umumiy aytiladi', () => {
    const w = (job: 'wash' | 'pack', kindName: string, count: number) => ({ job, kindName, count, workName: null });
    const own = line({ waiting: [w('wash', 'Yostiq', 3), w('wash', 'Adyol', 1), w('pack', 'Yostiq', 1)] });
    expect(lineWarnings(own, t)).toEqual([
      'linePage.signals.waiting.wash 4 workerHome.anyItem ',
      'linePage.signals.waiting.pack 1 yostiq ',
    ]);
  });
});

describe('buyurtmadagi buyumlar', () => {
  it('to‘rttagacha har biri alohida: tayyori oldinda, xodimniki oxirida', () => {
    const tiles = orderTiles([item('a', { mine: 'todo' }), item('b', { step: 'drying' }), item('c', { ready: true, step: null })], (s) => s, t);
    expect(tiles.map((x) => [x.key, x.label])).toEqual([
      ['c', 'workerHome.item.ready'],
      ['b', 'workerHome.item.drying'],
      ['a', 'workerHome.item.wash'],
    ]);
  });

  it('ko‘p buyum bir xil holat bo‘yicha yig‘iladi, hech biri tushib qolmaydi', () => {
    const many = Array.from({ length: 10 }, (_, i) => item(String(i), i < 4 ? { ready: true, step: null } : { mine: 'todo' }));
    expect(orderTiles(many, (s) => s, t).map((x) => [x.label, x.count])).toEqual([
      ['workerHome.item.ready', 4],
      ['workerHome.item.wash', 6],
    ]);
  });
});
