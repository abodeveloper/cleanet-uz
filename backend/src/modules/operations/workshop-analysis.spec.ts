import type { HistoryRow } from '../../common/utils/workshop-pace.query';
import { paceWork, workClockOf } from '../../common/utils/workshop-pace.util';
import {
  analyzeLine,
  canTakeJob,
  formatLineAnalysis,
  roundMinutes,
  type AnalysisStaff,
} from './workshop-analysis';

const clock = workClockOf({});
const TODAY = '2026-12-20';
const at = (day: number, minutes: number) =>
  new Date(Date.parse(`2026-12-${day}T08:00:00+05:00`) + minutes * 60_000);

type Step = { job: 'wash' | 'pack' | 'iron'; wait: number; work: number };
type Opts = {
  kind?: string;
  worker?: string;
  id?: string;
  returned?: boolean;
  drying?: number;
  dries?: boolean;
};

/** Bitta buyumning yo'li: ishlar ketma-ket, yuvishdan keyin quritish. */
function item(day: number, steps: Step[], opts: Opts = {}): HistoryRow[] {
  const id = opts.id ?? `${day}-${Math.random()}`;
  let t = 0;
  return steps.map(({ job, wait, work }) => {
    const ready = t;
    const start = ready + wait;
    t = start + work + (job === 'wash' ? (opts.drying ?? 0) : 0);
    return {
      itemId: id,
      workerId: opts.worker ?? 'zulfiya',
      returned: opts.returned ?? false,
      kind: opts.kind ?? 'parda',
      kindName: opts.kind ?? 'Parda',
      washLineId: 'nozik',
      dries: opts.dries ?? true,
      workName: job === 'iron' ? 'Dazmol' : null,
      job: job === 'iron' ? paceWork('Dazmol') : job,
      readyAt: at(day, ready),
      startedAt: at(day, start),
      completedAt: at(day, start + work),
    };
  });
}
const curtain = (day: number, ironWait: number, opts: Opts = {}) =>
  item(
    day,
    [
      { job: 'wash', wait: 30, work: 60 },
      { job: 'iron', wait: ironWait, work: 30 },
      { job: 'pack', wait: 20, work: 10 },
    ],
    { drying: 90, ...opts },
  );

const NAMES: Record<string, string> = {
  zulfiya: 'Zulfiya',
  nodira: 'Nodira',
  umid: 'Umid',
};
const staff = (over: Partial<AnalysisStaff> = {}): AnalysisStaff => ({
  nameOf: (id) => NAMES[id] ?? null,
  wasAway: () => null,
  allowed: () => ['zulfiya'],
  candidates: () => ['nodira', 'umid'],
  ...over,
});
const load = new Map([
  ['zulfiya', 900],
  ['nodira', 200],
  ['umid', 600],
]);
const run = (rows: HistoryRow[], people = staff(), loads = load) =>
  analyzeLine(rows, clock, people, TODAY, loads);
const days = (n: number, make: (day: number) => HistoryRow[]) =>
  Array.from({ length: n }, (_, i) => make(10 + i)).flat();

describe('bo‘lim tahlili', () => {
  it('tarix kam bo‘lsa xulosa yo‘q', () => {
    expect(run([])).toEqual({ status: 'thin' });
    expect(run(days(4, (d) => curtain(d, 300)))).toEqual({ status: 'thin' });
    // Yuvilgan, lekin qadoqlanmagan buyum yo'lning oxirigacha yurmagan.
    expect(
      run(days(8, (d) => item(d, [{ job: 'wash', wait: 10, work: 60 }]))),
    ).toEqual({ status: 'thin' });
  });

  it('eng ko‘p vaqt olayotgan navbatni topadi, qismlar jamidan oshmaydi', () => {
    const result = run(days(6, (d) => curtain(d, 300)));
    if (result.status === 'thin') throw new Error('thin');
    expect(result.status).toBe('queue');
    expect(result.queue).toEqual({
      job: { type: 'work', workName: 'Dazmol' },
      waitMinutes: 300,
      few: null,
    });
    expect(result.main).toMatchObject({
      kindName: 'Parda',
      count: 6,
      totalMinutes: 540,
      dryingMinutes: 90,
    });
    expect(result.main.steps.map((s) => s.job.type)).toEqual([
      'wash',
      'work',
      'pack',
    ]);
    expect(result.days).toBe(10);
  });

  it('bir necha buyum turib qolgani doimiy navbat emas: soni aytiladi, odam so‘ralmaydi', () => {
    // 12 tasi 40 daqiqada o'tgan, 2 tasi 600 daqiqa turgan: o'rtacha 120.
    const result = run(
      Array.from({ length: 14 }, (_, i) =>
        curtain(10 + (i % 8), i < 2 ? 600 : 40),
      ).flat(),
    );
    expect(result).toMatchObject({
      status: 'queue',
      queue: {
        job: { type: 'work', workName: 'Dazmol' },
        few: { count: 2, waitMinutes: 600, usualMinutes: 40 },
      },
      advice: null,
    });
    const text = formatLineAnalysis('Nozik', result);
    expect(text).toContain('14 tadan 2 tasi turib qolgan');
    expect(text).not.toContain('Asosiy navbat');
    expect(text).not.toContain('ruxsat');
  });

  it('kutish qisqa bo‘lsa navbat deb aytmaydi; quritish kutish emas', () => {
    const result = run(days(6, (d) => curtain(d, 30, { drying: 600 })));
    if (result.status === 'thin') throw new Error('thin');
    expect(result.status).toBe('ok');
    expect(result.queue).toBeNull();
    expect(result.advice).toBeNull();
    expect(result.main.dryingMinutes).toBe(600);
  });

  it('dazmol hamma buyumda bo‘lmasa o‘rtacha hammasiga bo‘linadi', () => {
    const plain = (d: number) =>
      item(
        d,
        [
          { job: 'wash', wait: 30, work: 60 },
          { job: 'pack', wait: 20, work: 10 },
        ],
        // «Quruq chiqdi»: vaqti kiritilgan turda bu — haqiqiy navbat.
        { drying: 0 },
      );
    const result = run([...days(5, (d) => curtain(d, 400)), ...days(5, plain)]);
    if (result.status === 'thin') throw new Error('thin');
    expect(result.queue?.waitMinutes).toBe(210);
    expect(result.main.totalMinutes).toBeGreaterThan(210);
  });

  describe('quritish vaqti kiritilmagan', () => {
    const carpet = (d: number, wait: number, opts: Opts = {}) =>
      item(
        d,
        [
          { job: 'wash', wait: 20, work: 60 },
          { job: 'pack', wait, work: 15 },
        ],
        { kind: 'Gilam', dries: false, ...opts },
      );

    it('qurish navbat deb aytilmaydi, odam ham so‘ralmaydi', () => {
      const result = run(days(6, (d) => carpet(d, 900)));
      expect(result).toMatchObject({
        status: 'unclear',
        queue: null,
        absence: null,
        advice: { type: 'set_drying' },
        main: { dryingMinutes: 900, dryingUnknown: true },
      });
      expect(formatLineAnalysis('Rotor', result)).toContain('noma’lum');
      // Dazmoldan keyingi kutish — aniq navbat.
      const after = run(
        days(6, (d) =>
          item(
            d,
            [
              { job: 'wash', wait: 20, work: 60 },
              { job: 'iron', wait: 600, work: 30 },
              { job: 'pack', wait: 400, work: 10 },
            ],
            { dries: false },
          ),
        ),
      );
      expect(after).toMatchObject({
        status: 'queue',
        queue: { job: { type: 'pack' }, waitMinutes: 390 },
      });
    });

    it('qisqa turgan bo‘lsa — uzoq navbat yo‘q', () => {
      expect(run(days(6, (d) => carpet(d, 20))).status).toBe('ok');
    });

    it('vaqt keyin kiritilsa undan oldingi buyumlar kirmaydi', () => {
      const old = days(6, (d) => carpet(d, 900, { dries: true }));
      expect(run(old)).toEqual({ status: 'thin' });
      const fresh = days(5, (d) =>
        carpet(d + 6, 20, { dries: true, drying: 600 }),
      );
      expect(run([...old, ...fresh])).toMatchObject({
        status: 'ok',
        main: { count: 5, dryingMinutes: 600, dryingUnknown: false },
      });
    });
  });

  it('jamoa — bitta namuna; qayta yuvilgan va unutilgan buyum kirmaydi', () => {
    const team = days(6, (d) => curtain(d, 300)).flatMap((r) => [
      r,
      { ...r, workerId: 'umid' },
    ]);
    const result = run([
      ...team,
      ...curtain(17, 5000, { returned: true }),
      ...curtain(18, 9000),
    ]);
    if (result.status === 'thin') throw new Error('thin');
    expect(result.main.count).toBe(6);
    expect(result.queue?.waitMinutes).toBe(300);
  });

  describe('odam ishda bo‘lmagan kunlari', () => {
    const rows = days(8, (d) =>
      [0, 1].flatMap(() => curtain(d, d >= 15 ? 360 : 150)),
    );
    const away = (from: number) =>
      staff({ wasAway: (_, date) => Number(date.slice(-2)) >= from });

    it('navbat sezilarli uzaysa aytadi', () => {
      const result = run(rows, away(15));
      expect(result).toMatchObject({
        absence: { worker: 'Zulfiya', awayMinutes: 360, otherMinutes: 150 },
      });
    });

    it('davomat yo‘q, kun kam yoki farq kichik bo‘lsa jim', () => {
      expect(run(rows)).toMatchObject({ absence: null });
      expect(run(rows, away(17))).toMatchObject({ absence: null });
      const flat = days(8, (d) => curtain(d, 300));
      expect(run(flat, away(14))).toMatchObject({ absence: null });
    });
  });

  describe('tavsiya', () => {
    const rows = days(6, (d) => curtain(d, 300));
    const advice = (people: AnalysisStaff, loads = load) => {
      const r = run(rows, people, loads);
      return r.status === 'thin' ? null : r.advice;
    };

    it('faqat bitta odam ruxsatli — yuki eng kam odam', () => {
      expect(advice(staff())).toEqual({
        type: 'grant',
        only: 'Zulfiya',
        worker: 'Nodira',
      });
    });

    it('ishlamayotgan yoki undan band odamni tavsiya qilmaydi', () => {
      expect(advice(staff(), new Map([['zulfiya', 900]]))).toEqual({
        type: 'only',
        only: 'Zulfiya',
      });
      expect(
        advice(
          staff({ candidates: () => ['umid'] }),
          new Map([
            ['zulfiya', 900],
            ['umid', 1200],
          ]),
        ),
      ).toEqual({ type: 'only', only: 'Zulfiya' });
    });

    it('bir necha odam ruxsatli bo‘lsa ruxsat haqida gap yo‘q', () => {
      expect(advice(staff({ allowed: () => ['zulfiya', 'umid'] }))).toBeNull();
    });
  });

  it('faqat dazmollaydigan odam ham nomzod; «Ajratilgan» dazmolga tegmaydi', () => {
    const ironer = { sides: [], works: true, hasJob: false };
    expect(canTakeJob(ironer, 'pack', false)).toBe(true);
    expect(canTakeJob(ironer, 'pack', true)).toBe(true);
    const washer = { sides: ['wash' as const], works: false, hasJob: false };
    expect(canTakeJob(washer, 'pack', false)).toBe(true);
    expect(canTakeJob(washer, 'pack', true)).toBe(false);
    expect(canTakeJob(washer, 'work', true)).toBe(true);
    // Boshqa bo'lim odami va shu ishni allaqachon qiladigan — yo'q.
    expect(canTakeJob({ ...ironer, works: false }, 'pack', false)).toBe(false);
    expect(canTakeJob({ ...ironer, hasJob: true }, 'work', false)).toBe(false);
  });

  it('matn: hamma son tayyor holda, nomlar tozalangan', () => {
    const result = run(days(6, (d) => curtain(d, 300)));
    const text = formatLineAnalysis('Nozik', result, (s) => s.toUpperCase());
    expect(text).toContain('Bo‘lim: NOZIK');
    expect(text).toContain('PARDA: 6 ta buyum, tsexda o‘rtacha 9 soat');
    expect(text).toContain('DAZMOL, o‘rtacha 5 soat kutadi');
    expect(text).toContain('faqat ZULFIYA ruxsatli');
    expect(formatLineAnalysis('Nozik', { status: 'thin' })).toContain(
      'ma’lumot hali kam',
    );
  });

  it('yaxlitlash', () => {
    expect([7, 44, 64, 178, 317].map(roundMinutes)).toEqual([
      5, 45, 60, 180, 330,
    ]);
  });
});
