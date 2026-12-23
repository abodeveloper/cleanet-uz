import { describe, expect, it } from 'vitest';
import type { MyWorkshop, MyWorkshopItem, MyWorkshopLine } from '@/modules/operations';
import { lineStages, lineTeam, lineTodo, lineWarnings, orderTiles } from './worker-line';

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
  todo: [],
  works: [],
  waiting: [],
  ...over,
});
const item = (id: string, over: Partial<MyWorkshopItem> = {}): MyWorkshopItem => ({
  itemId: id,
  lineId: 'rotor',
  lineName: 'Rotor',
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

describe('bo‘lim bosqichlari', () => {
  it('bitta ish — bitta karta; faqat o‘z ishi ochiladi', () => {
    const stages = lineStages(line(), t);
    expect(stages.map((x) => [x.key, x.count, x.late, x.mine])).toEqual([
      ['wash', 11, true, true],
      ['dry', 8, false, false],
      ['pack', 4, false, false],
    ]);
    expect(stages.map((x) => x.to)).toEqual(['/workshop/line/rotor/wash?tab=queued', null, null]);
    expect(stages[0]!.facts.map((f) => f.value)).toEqual(['linePage.status.pieces 2', 'linePage.status.pieces 6']);
    expect(stages[2]!.facts.map((f) => f.value)).toEqual(['linePage.status.pieces 1', 'linePage.status.pieces 4']);
  });

  it('har qo‘shimcha ish o‘z kartasida va buyum yo‘lidagi o‘rnida', () => {
    const work = { beforeWash: false, mine: true, kinds: ['Parda'], waiting: 1, active: 2 };
    const works = [
      { ...work, name: 'Dazmol', stepKey: 'work:dazmol' },
      { ...work, name: 'Chang qoqish', stepKey: 'work:chang', beforeWash: true, mine: false },
    ];
    const stages = lineStages(line({ works }), t);
    expect(stages.map((x) => x.key)).toEqual(['work:chang', 'wash', 'dry', 'work:dazmol', 'pack']);
    expect(stages[3]).toMatchObject({ title: 'Dazmol', count: 1, mine: true, to: '/workshop/line/rotor/work%3Adazmol' });
    expect(stages[3]!.facts[0]!.value).toBe('linePage.status.pieces 2');
    expect(stages[0]!.to).toBeNull();
  });

  it('quritish ro‘yxati qadoqlovchiga ochiladi, bo‘sh bo‘lsa yo‘q', () => {
    const packs = line({ mine: ['pack_queue'] });
    const dry = (l: MyWorkshopLine) => lineStages(l, t).find((x) => x.key === 'dry')!;
    expect(dry(packs).to).toBe('/workshop/line/rotor/pack?tab=drying');
    expect(dry({ ...packs, steps: { ...packs.steps, drying: 0 } })).toMatchObject({ to: null, note: 'linePage.worker.dryingNone' });
  });
});

describe('bosh sahifadagi bo‘lim qatori', () => {
  it('sizni nima kutyapti — bitta gap', () => {
    const wash = { job: 'wash' as const, stepKey: 'wash', workName: null, count: 4 };
    const iron = { job: 'work' as const, stepKey: 'work:dazmol', workName: 'Dazmol', count: 1 };
    expect(lineTodo([wash, iron], t)).toBe('workerHome.todo linePage.about.and workerHome.todoPart 4 washlines.job.wash workerHome.todoPart 1 dazmol');
    expect(lineTodo([wash], t)).toBe('workerHome.todo workerHome.todoPart 4 washlines.job.wash');
    expect(lineTodo([], t)).toBe('workerHome.todoNone');
  });
});

describe('bo‘limda kim nima qilyapti', () => {
  it('faqat shu bo‘limdagilar; boshqa bo‘limda ishlayotgani bo‘sh deb chiqmaydi', () => {
    const doing = (lineId: string) => ({ lineId, job: 'wash' as const, workName: null, kindName: 'Gilam', shortId: '1', lineName: lineId, count: 1 });
    const mate = (id: string, lineIds: string[], at: string[]) => ({ id, name: id, avatarUrl: null, lineIds, jobs: at.map(doing) });
    const team: MyWorkshop['team'] = [
      mate('bo‘sh', ['rotor'], []),
      mate('u yerda', ['rotor', 'nozik'], ['nozik']),
      mate('shu yerda', ['rotor'], ['nozik', 'rotor']),
      mate('begona', ['nozik'], []),
    ];
    expect(lineTeam(team, 'rotor').map((m) => [m.id, m.doing?.lineId ?? null, m.elsewhere])).toEqual([
      ['shu yerda', 'rotor', false],
      ['u yerda', 'nozik', true],
      ['bo‘sh', null, false],
    ]);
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
    const tiles = orderTiles([item('a', { mine: 'todo' }), item('b', { step: 'drying' }), item('c', { ready: true, step: null })], 'rotor', (s) => s, t);
    expect(tiles.map((x) => [x.key, x.label])).toEqual([
      ['c', 'workerHome.item.ready'],
      ['b', 'workerHome.item.drying'],
      ['a', 'workerHome.item.wash'],
    ]);
  });

  it('ko‘p buyum bir xil holat bo‘yicha yig‘iladi, hech biri tushib qolmaydi', () => {
    const many = Array.from({ length: 10 }, (_, i) => item(String(i), i < 4 ? { ready: true, step: null } : { mine: 'todo' }));
    expect(orderTiles(many, 'rotor', (s) => s, t).map((x) => [x.label, x.count])).toEqual([
      ['workerHome.item.ready', 4],
      ['workerHome.item.wash', 6],
    ]);
  });

  it('boshqa bo‘limdagi buyumda qaysi bo‘limligi ham yoziladi', () => {
    const other = item('a', { lineId: 'nozik', lineName: 'Nozik', step: 'drying' });
    expect(orderTiles([other], 'rotor', (s) => s, t)[0]!.label).toBe('workerHome.item.drying, Nozik');
  });
});
