import type { LogisticsChain } from '../notifications/notification-recipients.service';
import {
  problemHolder,
  problemsOf,
  stageKeys,
  withStages,
  type FailedVisitRow,
} from './logistics-problems';
import type { AttentionItem } from './logistics-rules';

/** «Hozir kimda» — xabar yuboruvchi bilan bir ro'yxat va bir kalitdan. */
describe('muammo hozir kimda', () => {
  const NOW = new Date('2026-12-28T07:00:00Z');
  const big: LogisticsChain = {
    workshop: ['pack'],
    office: ['op1', 'op2'],
    owner: ['boss'],
    operators: ['op1', 'op2'],
    vehicles: ['boss', 'garage'],
  };
  const small: LogisticsChain = {
    workshop: ['boss'],
    office: ['boss'],
    owner: ['boss'],
    operators: [],
    vehicles: ['boss', 'garage'],
  };
  const late: AttentionItem = {
    kind: 'driver_overdue',
    severity: 'bad',
    orderId: 'o1',
    orderNumber: 1,
    phase: 'pickup',
    customerName: 'Nodira',
    driverId: 'drv',
    driverName: 'Bekzod',
    minutes: 40,
    startedAt: '2026-12-28T06:20:00.000Z',
  };
  const failed = (failedAt: string): FailedVisitRow => ({
    order: { id: 'o2', orderNumber: 2, customerName: 'Nigora' },
    reason: 'not_home',
    failedAt,
    driverName: 'Bekzod',
    note: null,
  });
  /** `told` — bosqich → necha daqiqa oldin aytilgan. */
  const holder = (
    board: { attention?: AttentionItem[]; failedVisits?: FailedVisitRow[] },
    chain: LogisticsChain,
    told: Record<string, number> = {},
    viewer = 'op1',
  ) => {
    const [p] = withStages(problemsOf({ attention: [], ...board }, NOW), chain);
    const ages = new Map(
      stageKeys([p]).flatMap((key) => {
        const age = told[key.split(':').pop()!];
        return age == null ? [] : [[key, age] as [string, number]];
      }),
    );
    return problemHolder(p, ages, viewer);
  };

  it('skan hali yurmagan — birinchi javobgarda, vaqtsiz', () => {
    expect(holder({ attention: [late] }, big)).toEqual({
      party: 'driver',
      minutes: null,
      me: false,
      yours: false,
    });
  });

  it('oxirgi aytilgan bosqich ko‘rinadi', () => {
    expect(
      holder({ attention: [late] }, big, { driver: 40, office: 25 }),
    ).toMatchObject({ party: 'office', minutes: 25, me: false });
    expect(
      holder(
        { attention: [late] },
        big,
        { driver: 70, office: 55, owner: 25 },
        'boss',
      ),
    ).toMatchObject({ party: 'owner', minutes: 25, me: true });
  });

  it('kichik korxona: ofis o‘rnida rahbarning o‘zi — «Sizda»', () => {
    const at = new Date(NOW.getTime() - 18 * 60_000).toISOString();
    expect(holder({ failedVisits: [failed(at)] }, small, {}, 'boss')).toEqual({
      party: 'office',
      minutes: 18,
      me: true,
      yours: true,
    });
  });

  it('rahbarga chiqqani ofisniki bo‘lib qoladi, ofisdagisi esa hali rahbarniki emas', () => {
    const yours = (told: Record<string, number>, viewer: string) =>
      holder({ attention: [late] }, big, told, viewer)?.yours;
    expect(yours({ driver: 5 }, 'op1')).toBe(false);
    expect(yours({ driver: 40, office: 25 }, 'op1')).toBe(true);
    expect(yours({ driver: 40, office: 25 }, 'boss')).toBe(false);
    expect(yours({ driver: 70, office: 55, owner: 25 }, 'op1')).toBe(true);
    expect(yours({ driver: 70, office: 55, owner: 25 }, 'boss')).toBe(true);
  });

  it('joy oldingi uzilishda aytilgan — bu yangi uzilish, vaqti ko‘rsatilmaydi', () => {
    const lost: AttentionItem = {
      kind: 'signal_lost',
      severity: 'warn',
      driverId: 'drv',
      driverName: 'Bekzod',
      minutes: 20,
    };
    expect(holder({ attention: [lost] }, big, { office: 300 })).toMatchObject({
      party: 'office',
      minutes: null,
    });
  });
});
