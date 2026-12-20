import { describe, expect, it } from 'vitest';
import { isSeparateLine, jobColumns, kindPath, lineTeam, lineWorkers, policyConflicts, type WashLinesOverview } from './wash-lines';

type Worker = WashLinesOverview['workers'][number];
const worker = (id: string, extra: Partial<Worker> = {}): Worker => ({
  id,
  fullName: id,
  role: 'washer',
  wash: [],
  pack: [],
  works: [],
  ...extra,
});

const base: WashLinesOverview = {
  lines: [
    { id: 'rotor', name: 'Rotor' },
    { id: 'soft', name: 'Nozik' },
  ],
  categories: [
    { key: 'carpet', name: 'Gilam', kind: 'carpet', lineId: 'rotor' },
    { key: 'curtain', name: 'Parda', kind: 'curtain', lineId: 'soft' },
    { key: 'pillow', name: 'Yostiq', kind: 'pillow', lineId: 'soft' },
    { key: 'toy', name: 'O‘yinchoq', kind: 'toy', lineId: null },
  ],
  works: [
    { key: 'dust', name: 'Changdan tozalash', leg: 'before_wash', categoryKeys: ['carpet'], optionalKeys: [] },
    { key: 'iron', name: 'Dazmol', leg: 'after_wash', categoryKeys: ['curtain'], optionalKeys: [] },
  ],
  workers: [],
};

const names = (rows: ReturnType<typeof lineTeam>) =>
  rows.map((r) => [r.kind === 'job' ? r.job : r.work.key, r.people.map((w) => w.id)]);

describe('lineTeam', () => {
  it('ish tartibida, qo‘shimcha ish faqat o‘z buyum turi bor bo‘limda', () => {
    const data = {
      ...base,
      workers: [
        worker('aziz', { wash: ['rotor'] }),
        worker('doston', { pack: ['rotor'] }),
        worker('umid', { wash: ['soft', 'rotor'], pack: ['soft'], works: ['curtain|iron'] }),
      ],
    };
    expect(names(lineTeam(data, 'rotor'))).toEqual([
      ['dust', []],
      ['wash', ['aziz', 'umid']],
      // Nozikda qadoqlaydi, Rotorda — yo‘q: ruxsat bo‘lim bo‘yicha.
      ['pack', ['doston']],
    ]);
    expect(names(lineTeam(data, 'soft'))).toEqual([
      ['wash', ['umid']],
      ['iron', ['umid']],
      ['pack', ['umid']],
    ]);
  });

  it('boshqa buyum turining dazmoliga ruxsat pardaga o‘tmaydi', () => {
    const data = { ...base, workers: [worker('umid', { works: ['sheet|iron'] })] };
    expect(lineTeam(data, 'soft').find((r) => r.kind === 'work')?.people).toEqual([]);
  });

  it('bo‘limsiz buyumlarni hamma ko‘radi', () => {
    const data = { ...base, workers: [worker('aziz', { wash: ['rotor'] })] };
    expect(names(lineTeam(data, null))).toEqual([
      ['wash', ['aziz']],
      ['pack', []],
    ]);
  });

  it('ish buyum darajasida: dazmol pardaning yo‘lida bor, yostiqnikida yo‘q', () => {
    const data = { ...base, workers: [worker('umid', { wash: ['soft', 'rotor'], pack: ['soft'], works: ['curtain|iron'] })] };
    const keys = (key: string) => kindPath(data, 'soft', key).map((r) => (r.kind === 'job' ? r.job : r.work.key));
    expect(keys('curtain')).toEqual(['wash', 'iron', 'pack']);
    expect(keys('pillow')).toEqual(['wash', 'pack']);
  });

  it('bo‘lim xodimlari — har biri bir marta, boshqa bo‘limdagilarsiz', () => {
    const data = {
      ...base,
      workers: [
        worker('umid', { wash: ['soft', 'rotor'], pack: ['soft'], works: ['curtain|iron'] }),
        worker('aziz', { wash: ['rotor'] }),
        worker('zulfiya', { works: ['curtain|iron'] }),
      ],
    };
    expect(lineWorkers(data, 'soft').map((w) => w.id)).toEqual(['umid', 'zulfiya']);
  });

  it('ruxsat jadvali: ustun — bo‘lim, dazmol faqat pardali ustunda; bo‘limsiz korxonada bitta ustun', () => {
    expect(jobColumns(base).map((c) => [c.lineId, c.works.map((w) => `${w.name} ${w.kind}`)])).toEqual([
      ['rotor', ['Changdan tozalash Gilam']],
      ['soft', ['Dazmol Parda']],
    ]);
    const single = { ...base, lines: [], categories: base.categories.map((c) => ({ ...c, lineId: null })) };
    expect(jobColumns(single).map((c) => [c.lineId, c.works.length])).toEqual([['all', 2]]);
  });
});

describe('«Ajratilgan» bo‘limda eski ruxsat jim qolmaydi (egasi, 2026-12-20)', () => {
  const person = (id: string, wash: string[], pack: string[]) => ({ id, fullName: id, role: 'washer' as const, wash, pack, works: [] });
  const data = (over: Partial<WashLinesOverview>): WashLinesOverview => ({
    lines: [
      { id: 'rotor', name: 'Rotor', multiJobPolicy: null },
      { id: 'nozik', name: 'Nozik', multiJobPolicy: 'separate' },
    ],
    categories: [],
    works: [],
    workers: [person('umid', ['rotor', 'nozik'], ['rotor', 'nozik']), person('vali', ['nozik'], ['rotor'])],
    ...over,
  });
  const names = (d: WashLinesOverview, line: string) => policyConflicts(d, line).map((w) => w.id);

  it('bo‘lim siyosati ustun, bo‘lmasa korxonaniki', () => {
    expect(names(data({}), 'nozik')).toEqual(['umid']);
    expect(names(data({}), 'rotor')).toEqual([]);
    expect(names(data({ defaultWorkPolicy: 'separate' }), 'rotor')).toEqual(['umid']);
    expect([isSeparateLine(data({}), 'nozik'), isSeparateLine(data({}), 'rotor')]).toEqual([true, false]);
  });

  it('bo‘lim ochilmagan korxonada ham', () => {
    const solo = data({ lines: [], defaultWorkPolicy: 'separate', workers: [person('umid', ['all'], ['all'])] });
    expect(names(solo, 'all')).toEqual(['umid']);
  });
});
