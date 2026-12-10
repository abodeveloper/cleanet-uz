import { describe, expect, it } from 'vitest';
import { kindPath, lineTeam, lineWorkers, type WashLinesOverview } from './wash-lines';

type Worker = WashLinesOverview['workers'][number];
const worker = (id: string, role: Worker['role'], extra: Partial<Worker> = {}): Worker => ({
  id,
  fullName: id,
  role,
  lineIds: [],
  both: false,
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
        worker('aziz', 'washer', { lineIds: ['rotor'] }),
        worker('doston', 'packager', { lineIds: ['rotor'] }),
        worker('umid', 'washer', { lineIds: ['soft'], both: true, works: ['iron'] }),
      ],
    };
    expect(names(lineTeam(data, 'rotor'))).toEqual([
      ['dust', []],
      ['wash', ['aziz']],
      ['pack', ['doston']],
    ]);
    expect(names(lineTeam(data, 'soft'))).toEqual([
      ['wash', ['umid']],
      ['iron', ['umid']],
      ['pack', ['umid']],
    ]);
  });

  it('bo‘limi belgilanmagan xodim hamma bo‘limda chiqadi', () => {
    const data = { ...base, workers: [worker('sardor', 'washer')] };
    expect(lineTeam(data, 'rotor').find((r) => r.kind === 'job' && r.job === 'wash')?.people).toHaveLength(1);
    expect(lineTeam(data, 'soft').find((r) => r.kind === 'job' && r.job === 'wash')?.people).toHaveLength(1);
  });

  it('biriktirilgan, lekin boshqa bo‘limdagi ish bajaruvchi — `assigned` da qoladi', () => {
    const data = { ...base, workers: [worker('umid', 'packager', { lineIds: ['rotor'], works: ['iron'] })] };
    const iron = lineTeam(data, 'soft').find((r) => r.kind === 'work');
    expect(iron?.kind === 'work' && [iron.people.length, iron.assigned.length]).toEqual([0, 1]);
  });

  it('bo‘limsiz buyumlarni hamma ko‘radi', () => {
    const data = { ...base, workers: [worker('aziz', 'washer', { lineIds: ['rotor'] })] };
    expect(names(lineTeam(data, null))).toEqual([
      ['wash', ['aziz']],
      ['pack', []],
    ]);
  });

  it('ish buyum darajasida: dazmol pardaning yo‘lida bor, yostiqnikida yo‘q', () => {
    const data = { ...base, workers: [worker('umid', 'washer', { lineIds: ['soft'], both: true, works: ['iron'] })] };
    const keys = (key: string) => kindPath(data, 'soft', key).map((r) => (r.kind === 'job' ? r.job : r.work.key));
    expect(keys('curtain')).toEqual(['wash', 'iron', 'pack']);
    expect(keys('pillow')).toEqual(['wash', 'pack']);
  });

  it('bo‘lim xodimlari — har biri bir marta, boshqa bo‘limdagilarsiz', () => {
    const data = {
      ...base,
      workers: [
        worker('umid', 'washer', { lineIds: ['soft'], both: true, works: ['iron'] }),
        worker('aziz', 'washer', { lineIds: ['rotor'] }),
        worker('sardor', 'packager'),
      ],
    };
    expect(lineWorkers(data, 'soft').map((w) => w.id)).toEqual(['umid', 'sardor']);
  });
});
