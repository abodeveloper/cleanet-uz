import {
  flowSpansOf,
  flowWeekOf,
  isOnTime,
  lateReasonOf,
  lateRowsOf,
  weekEndOf,
  weekStartOf,
  type FlowItem,
  type LateItem,
  type LateStep,
} from './workshop-flow';

const at = (day: number, time = '12:00') =>
  new Date(`2026-12-${String(day).padStart(2, '0')}T${time}:00+05:00`);
const item = (over: Partial<FlowItem>): FlowItem => ({
  arrivals: [],
  finishes: [],
  removedAt: null,
  ...over,
});

describe('flowSpansOf: buyum tsexda qachon turgan', () => {
  it('kelish va qadoqlash — bitta oraliq; jurnal va ustun takrori sanalmaydi', () => {
    const spans = flowSpansOf(
      item({
        arrivals: [at(14), at(14, '13:00')],
        finishes: [at(15), new Date(+at(15) + 40)],
      }),
    );
    expect(spans).toEqual([{ in: at(14), out: at(15), how: 'finished' }]);
  });

  it('tayyor bo‘lgach qaytgan buyum — yangi kelish', () => {
    const spans = flowSpansOf(
      item({ arrivals: [at(14), at(16)], finishes: [at(15)] }),
    );
    expect(spans).toEqual([
      { in: at(14), out: at(15), how: 'finished' },
      { in: at(16), out: null, how: null },
    ]);
  });

  it('qadoqlanmasdan qayta yuvilgani — o‘sha oraliq davomi', () => {
    expect(
      flowSpansOf(item({ arrivals: [at(14), at(16)], finishes: [at(17)] })),
    ).toHaveLength(1);
  });

  it('bekor qilingani chiqib ketgan, tayyor bo‘lgan emas', () => {
    expect(
      flowSpansOf(item({ arrivals: [at(14)], removedAt: at(15) })),
    ).toEqual([{ in: at(14), out: at(15), how: 'removed' }]);
  });

  it('tayyor buyum keyin yo‘qolsa «tayyor» sanog‘i o‘zgarmaydi', () => {
    expect(
      flowSpansOf(
        item({ arrivals: [at(14)], finishes: [at(15)], removedAt: at(18) }),
      ),
    ).toEqual([{ in: at(14), out: at(15), how: 'finished' }]);
  });

  it('kelgani yozilmagan eski buyum — shu payt kelgan', () => {
    expect(flowSpansOf(item({ finishes: [at(15)] }))).toEqual([
      { in: at(15), out: at(15), how: 'finished' },
    ]);
    expect(flowSpansOf(item({}))).toEqual([]);
  });
});

describe('flowWeekOf: 14–20-dekabr', () => {
  const week = {
    start: '2026-12-14',
    from: at(14, '00:00'),
    to: at(21, '00:00'),
    now: at(23),
  };
  const calendar = { workDays: [1, 2, 3, 4, 5, 6], holidays: [] };
  const spans = [
    // O'tgan haftadan qolgan ikkitasi: biri seshanba tugadi, biri hali turibdi.
    item({ arrivals: [at(10)], finishes: [at(15)] }),
    item({ arrivals: [at(11)] }),
    // Undan oldin tugagani hech qayerda yo'q.
    item({ arrivals: [at(9)], finishes: [at(10)] }),
    item({ arrivals: [at(14)], finishes: [at(16)] }),
    // Tayyor bo'lib, juma kuni qayta yuvishga qaytgan.
    item({ arrivals: [at(14), at(18)], finishes: [at(15)] }),
    item({ arrivals: [at(17)], removedAt: at(18) }),
    // Keyingi hafta kelgan.
    item({ arrivals: [at(21, '00:00')] }),
  ].flatMap(flowSpansOf);

  it('sonlar bir-biriga to‘g‘ri keladi', () => {
    const f = flowWeekOf(spans, week, calendar);
    expect(f).toMatchObject({
      before: 2,
      arrived: 4,
      finished: 3,
      removed: 1,
      after: 2,
    });
    expect(f.before + f.arrived - f.finished - f.removed).toBe(f.after);
    const sum = (k: 'arrived' | 'finished') =>
      f.days.reduce((n, d) => n + d[k], 0);
    expect([sum('arrived'), sum('finished')]).toEqual([f.arrived, f.finished]);
  });

  it('dam olish kuni ish bo‘lmasa chiqmaydi, bo‘lsa — chiqadi', () => {
    expect(flowWeekOf(spans, week, calendar).days).toHaveLength(6);
    const sunday = flowSpansOf(item({ arrivals: [at(20)] }));
    expect(
      flowWeekOf([...spans, ...sunday], week, calendar).days.at(-1),
    ).toEqual({ date: '2026-12-20', arrived: 1, finished: 0 });
    expect(flowWeekOf(spans, week, null).days).toHaveLength(7);
  });

  it('joriy haftada bugundan keyingi kun yo‘q', () => {
    const f = flowWeekOf(
      spans,
      { start: '2026-12-21', from: at(21, '00:00'), to: at(23), now: at(23) },
      calendar,
    );
    expect(f.days.map((d) => d.date)).toEqual([
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
    ]);
    expect(f.after).toBe(3);
  });

  it('hafta dushanbadan', () => {
    expect(weekStartOf('2026-12-20')).toBe('2026-12-14');
    expect(weekStartOf('2026-12-21')).toBe('2026-12-21');
    expect(weekEndOf('2026-12-14', calendar)).toBe('2026-12-19');
    expect(weekEndOf('2026-12-14', null)).toBe('2026-12-20');
  });
});

describe('lateReasonOf: bitta buyurtmaga bitta sabab', () => {
  const order = { deadline: at(16, '18:00') };
  const own = (over: Partial<LateItem> = {}): LateItem => ({
    itemId: 'a',
    shortId: '396-2',
    kindName: 'Gilam',
    arrivedAt: at(14),
    returned: false,
    usualTotal: 2 * 1440,
    ...over,
  });
  const step = (over: Partial<LateStep> = {}): LateStep => ({
    itemId: 'a',
    job: 'pack',
    workName: null,
    stage: 'waiting',
    from: at(15),
    minutes: 540,
    usual: 120,
    // Ish vaqti alohida berilmasa — oddiy soatga teng.
    worked: over.minutes ?? 540,
    ...over,
  });

  it('odatdagidan eng ko‘p oshgan kutish', () => {
    expect(
      lateReasonOf(
        order,
        [own()],
        [
          step({ job: 'wash', minutes: 300, usual: 60 }),
          step(),
          step({ stage: 'active', job: 'wash', minutes: 40, usual: 30 }),
        ],
      ),
    ).toMatchObject({ type: 'wait', job: 'pack', minutes: 540, usual: 120 });
  });

  it('muddatdan keyin boshlangan kutish sabab emas', () => {
    expect(lateReasonOf(order, [own()], [step({ from: at(17) })]).type).toBe(
      'unknown',
    );
  });

  it('odatda ham shuncha kutiladigan bo‘lsa sabab emas', () => {
    expect(
      lateReasonOf(order, [own()], [step({ minutes: 310, usual: 300 })]).type,
    ).toBe('unknown');
  });

  it('tun kutish emas: oddiy soatda 16, ish vaqtida 1 soat', () => {
    expect(
      lateReasonOf(order, [own()], [step({ minutes: 960, worked: 60 })]).type,
    ).toBe('unknown');
  });

  it('ishning o‘zi cho‘zilgan', () => {
    expect(
      lateReasonOf(
        order,
        [own()],
        [step({ stage: 'active', job: 'wash', minutes: 400, usual: 90 })],
      ),
    ).toMatchObject({ type: 'slow', job: 'wash' });
  });

  it('muddat qisqa: 1 kun berilgan, odatda 2 kun', () => {
    expect(
      lateReasonOf(order, [own({ arrivedAt: at(15, '18:00') })], []),
    ).toMatchObject({ type: 'short', minutes: 1440, usual: 2880 });
    // 1 kun 18 soat berilgan, odatda 2 kun — farq sabab deyishga kam.
    expect(
      lateReasonOf(order, [own({ arrivedAt: at(15, '00:00') })], []).type,
    ).toBe('unknown');
  });

  it('muddat qisqa bo‘lsa ham navbatda turib qolgani aytiladi', () => {
    expect(
      lateReasonOf(order, [own({ arrivedAt: at(15, '18:00') })], [step()]).type,
    ).toBe('wait');
  });

  it('tsexga muddatdan keyin kelgan va qayta yuvilgani birinchi', () => {
    expect(
      lateReasonOf(order, [own({ arrivedAt: at(17) })], [step()]).type,
    ).toBe('arrived_late');
    expect(lateReasonOf(order, [own({ returned: true })], [step()]).type).toBe(
      'rewash',
    );
  });
});

describe('lateRowsOf', () => {
  const now = at(23);
  const late = (
    n: string,
    readyAt: Date | null,
    minutes: number | null,
    type: 'wait' | 'unknown' = 'wait',
  ) => ({
    order: {
      orderId: n,
      orderNumber: n,
      customerName: 'Mijoz',
      deadline: at(16),
      readyAt,
    },
    reason: {
      type,
      job: type === 'wait' ? ('pack' as const) : null,
      workName: null,
      item: null,
      minutes,
      usual: type === 'wait' ? 120 : null,
    },
  });

  it('yig‘indi kechikkanlar soniga teng, sababsizi oxirida', () => {
    const list = [
      late('1', null, null, 'unknown'),
      late('2', null, null, 'unknown'),
      late('3', at(16, '17:00'), 600),
      late('4', null, null, 'unknown'),
      late('5', null, 480),
    ];
    const rows = lateRowsOf(list, now);
    expect(rows.map((r) => [r.type, r.orders.length])).toEqual([
      ['wait', 2],
      ['unknown', 3],
    ]);
    expect(rows[0]).toMatchObject({ minutes: 540, usual: 120 });
    // Hali tayyor emasi birinchi: kechikishi davom etyapti.
    expect(rows[0].orders.map((o) => [o.orderNumber, o.lateMinutes])).toEqual([
      ['5', 7 * 1440],
      ['3', 300],
    ]);
    expect(rows[0].orders[0].open).toBe(true);
  });

  it('vaqtida: aynan muddatida tayyor bo‘lgani ham', () => {
    expect(isOnTime({ deadline: at(16), readyAt: at(16) })).toBe(true);
    expect(isOnTime({ deadline: at(16), readyAt: null })).toBe(false);
  });
});
