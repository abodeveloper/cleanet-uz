import { OrderLifecycleStatus as S } from '../../common/enums';
import type { ItemDelay } from '../../common/utils/item-step.util';
import type { ItemPathStep } from '../../common/utils/item-path.util';
import {
  buildWorkshopPace,
  paceWork,
  workClockOf,
  type PaceJob,
} from '../../common/utils/workshop-pace.util';
import {
  earliestReady,
  lineSignals,
  orderSignal,
  type OrderSignalItem,
  type SignalItem,
} from './workshop-signals';

const at = (day: number, time: string) =>
  new Date(`2026-12-${day}T${time}:00+05:00`);
const now = at(18, '12:00');
const iron = paceWork('Dazmol');
const nobody = { absent: [], busy: [], free: [] };

const delay = (over: Partial<ItemDelay> = {}): ItemDelay => ({
  stage: 'waiting',
  job: iron,
  since: at(18, '09:00'),
  minutes: 180,
  usual: 50,
  late: true,
  ...over,
});
const item = (id: string, over: Partial<SignalItem> = {}): SignalItem => ({
  itemId: id,
  shortId: `150-${id}`,
  orderId: 'o',
  kindKey: 'parda',
  kindName: 'Parda',
  step: 'after_work',
  delay: delay(),
  workName: 'Dazmol',
  workers: [],
  ...over,
});
const run = (over: Partial<Parameters<typeof lineSignals>[0]>) =>
  lineSignals({
    items: [],
    unheld: { wash: [], pack: [] },
    inactive: [],
    staffOf: () => nobody,
    ...over,
  });

describe('bo‘lim signallari', () => {
  it('kutayotganlar guruh bo‘lib chiqadi, eng uzog‘i va odatdagisi bilan', () => {
    const asked: PaceJob[] = [];
    const signals = run({
      items: [
        item('1'),
        item('2', { delay: delay({ minutes: 190 }) }),
        item('3', { delay: delay({ late: false, minutes: 20 }) }),
      ],
      staffOf: (job) => {
        asked.push(job);
        return { ...nobody, absent: ['Zulfiya Karimova'] };
      },
    });
    expect(asked).toEqual([iron]);
    expect(signals).toEqual([
      {
        type: 'waiting',
        job: 'work',
        workName: 'Dazmol',
        stepKey: iron,
        kindName: 'Parda',
        count: 2,
        oldestMinutes: 190,
        usualMinutes: 50,
        staff: { ...nobody, absent: ['Zulfiya Karimova'] },
      },
    ]);
  });

  it('egasiz buyum bir marta chiqadi — uzoq yuvilayotgan bo‘lsa ham', () => {
    const washing = item('4', {
      step: 'washing',
      delay: delay({ stage: 'active', job: 'wash' }),
    });
    expect(
      run({ items: [washing], unheld: { wash: [washing], pack: [] } }),
    ).toEqual([{ type: 'unheld', job: 'wash', shortIds: ['150-4'] }]);
    expect(run({ items: [washing] })[0]).toMatchObject({
      type: 'active',
      job: 'wash',
      workName: null,
      shortId: '150-4',
    });
  });

  it('kechikkani bo‘lmasa — signal yo‘q', () => {
    expect(run({ items: [item('5', { delay: null })] })).toEqual([]);
  });
});

describe('buyurtma signallari', () => {
  const part = (over: Partial<OrderSignalItem>): OrderSignalItem => ({
    kindName: 'Gilam',
    status: S.IN_STORAGE,
    step: null,
    workName: null,
    packagedAt: at(17, '15:00'),
    readyBy: null,
    known: true,
    ...over,
  });
  const curtain = part({
    kindName: 'Parda',
    status: S.WASHED,
    step: 'after_work',
    workName: 'Dazmol',
    packagedAt: null,
    readyBy: at(18, '13:00'),
  });

  it('kechadan beri tayyor qismni boshqasi ushlab turibdi', () => {
    const signal = orderSignal([part({}), part({}), curtain], null, now);
    expect(signal).toMatchObject({
      type: 'partial',
      ready: [{ kindName: 'Gilam', count: 2 }],
      waiting: [{ kindName: 'Parda', count: 1, workName: 'Dazmol' }],
      overdue: false,
    });
    // Bugun tayyor bo'lgani hali ushlab turilgan emas.
    expect(
      orderSignal([part({ packagedAt: at(18, '10:00') }), curtain], null, now),
    ).toBeNull();
    // Hammasi tayyor — sexda ish qolmagan.
    expect(orderSignal([part({})], at(17, '10:00'), now)).toBeNull();
  });

  it('muddat: o‘tgan, ulgurmaydigan va ulguradigan', () => {
    expect(orderSignal([curtain], at(18, '18:00'), now)).toBeNull();
    expect(orderSignal([curtain], at(18, '12:30'), now)).toMatchObject({
      type: 'risk',
      kindName: 'Parda',
      readyAt: at(18, '13:00'),
    });
    expect(orderSignal([curtain], at(18, '11:00'), now)?.type).toBe('overdue');
    // Soat yarim soatga tepaga; me'yori noma'lum bo'lsa aytilmaydi.
    const odd = { ...curtain, readyBy: at(18, '13:11') };
    expect(orderSignal([odd], at(18, '12:30'), now)).toMatchObject({
      readyAt: at(18, '13:30'),
    });
    expect(
      orderSignal([{ ...odd, known: false }], at(18, '12:30'), now),
    ).toMatchObject({ type: 'risk', readyAt: null });
  });
});

describe('eng erta tayyor bo‘lishi', () => {
  const clock = workClockOf({ workStart: 9 * 60, workEnd: 18 * 60 });
  const history = (['wash', 'pack'] as const).flatMap((job) =>
    Array.from({ length: 5 }, (_, i) => ({
      itemId: `${i}`,
      kind: 'gilam',
      job,
      readyAt: null,
      startedAt: at(17, '10:00'),
      completedAt: at(17, '11:00'),
    })),
  );
  const path: ItemPathStep[] = [
    { kind: 'wash', name: null, state: 'now' },
    { kind: 'dry', name: null, state: 'next' },
    { kind: 'pack', name: null, state: 'next' },
  ];
  const ready = (over: Partial<Parameters<typeof earliestReady>[0]>) =>
    earliestReady({
      path,
      kind: 'gilam',
      pace: buildWorkshopPace(clock, history),
      delay: null,
      dryReadyAt: null,
      dryingMinutes: 240,
      now,
      ...over,
    });

  it('yuvish + quritish + qadoqlash; ish kuni tugasa ertasiga o‘tadi', () => {
    expect(ready({})).toEqual(at(18, '18:00'));
    expect(ready({ now: at(18, '16:00') })).toEqual(at(19, '10:00'));
  });

  it('boshlangan ishning o‘tgan vaqti ayriladi, tarixsiz ish 0 sanaladi', () => {
    expect(
      ready({
        delay: delay({ stage: 'active', job: 'wash', since: at(18, '11:30') }),
      }),
    ).toEqual(at(18, '17:30'));
    expect(ready({ pace: buildWorkshopPace(clock, []) })).toEqual(
      at(18, '16:00'),
    );
  });
});
