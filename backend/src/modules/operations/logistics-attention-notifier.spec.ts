import type { AttentionItem } from './logistics-rules';
import { LOGISTICS_NOTIFY_MAX } from './logistics-attention-notify';
import { LogisticsAttentionNotifier } from './logistics-attention-notifier.service';

/** Skanerning o'zi: kimga, nechta va takrorsiz. Matnlar — qo'shni specda. */
describe('LogisticsAttentionNotifier', () => {
  const overdue = (n: number): AttentionItem => ({
    kind: 'driver_overdue',
    severity: 'bad',
    orderId: `o${n}`,
    orderNumber: n,
    customerName: 'Nodira',
    phase: 'pickup',
    driverId: 'drv-1',
    driverName: 'Bekzod',
    minutes: 40,
  });

  function setup(attention: AttentionItem[]) {
    const keys = new Set<string>();
    const sent: {
      recipientId: string;
      msg: string;
      order: number;
      watch?: boolean;
      quiet?: boolean;
    }[] = [];
    const notifier = new LogisticsAttentionNotifier(
      {} as never,
      {
        find: ({ where }: { where: { reminderKey: { value: string[] } } }) =>
          Promise.resolve(
            where.reminderKey.value
              .filter((k) => keys.has(k))
              .map((reminderKey) => ({ reminderKey })),
          ),
        insert: ({ reminderKey }: { reminderKey: string }) => {
          if (keys.has(reminderKey))
            return Promise.reject(new Error('duplicate'));
          keys.add(reminderKey);
          return Promise.resolve();
        },
      } as never,
      {
        getLogistics: () =>
          Promise.resolve({ attention, demand: { status: 'enough' } }),
      } as never,
      {
        deliver: (_c: string, rows: Record<string, any>[]) => {
          for (const r of rows) {
            sent.push({
              recipientId: r.recipientId,
              msg: r.data.msg,
              order: r.data.orderNumber,
              watch: r.watch,
              quiet: r.quiet,
            });
          }
          return Promise.resolve();
        },
      } as never,
      { operatorsAndAdmins: () => Promise.resolve(['boss']) } as never,
    );
    return { notifier, sent };
  }

  it('birinchi 12 tadan keyingilari navbatdagi skanda aytiladi, hech biri takrorlanmaydi', async () => {
    const all = Array.from({ length: 30 }, (_, i) => overdue(i + 1));
    const { notifier, sent } = setup(all);
    const counts = [];
    for (let i = 0; i < 4; i += 1)
      counts.push(await notifier.scanCompany('c1'));
    expect(counts).toEqual([LOGISTICS_NOTIFY_MAX, LOGISTICS_NOTIFY_MAX, 6, 0]);
    const told = sent
      .filter((s) => s.recipientId === 'boss')
      .map((s) => s.order);
    expect(told).toEqual(all.map((a) => a.orderNumber));
  });

  it('haydovchi o‘z muammosini biladi — o‘chirib bo‘lmaydigan nusxa', async () => {
    const { notifier, sent } = setup([overdue(1)]);
    await notifier.scanCompany('c1');
    expect(sent).toEqual([
      expect.objectContaining({
        recipientId: 'boss',
        msg: 'logistics_driver_overdue',
        watch: true,
      }),
      expect.objectContaining({
        recipientId: 'drv-1',
        msg: 'logistics_driver_overdue_mine',
        watch: undefined,
      }),
    ]);
  });

  it('haydovchi hal qila olmaydigani unga bormaydi; tunab qolgan gilam jim aytiladi', async () => {
    const { notifier, sent } = setup([
      { ...overdue(1), kind: 'stuck_handover', step: 'handed_over' },
      {
        kind: 'signal_lost',
        severity: 'warn',
        driverId: 'drv-1',
        driverName: 'Bekzod',
        minutes: 20,
      },
      { ...overdue(2), kind: 'stuck_in_van', overnight: true },
    ]);
    await notifier.scanCompany('c1');
    expect(sent.filter((s) => s.recipientId === 'drv-1')).toEqual([
      expect.objectContaining({
        msg: 'logistics_stuck_in_van_mine',
        order: 2,
        quiet: true,
      }),
    ]);
  });
});
