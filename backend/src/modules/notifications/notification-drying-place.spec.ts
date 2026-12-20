import {
  OrderActivityType,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  UserRole,
} from '../../common/enums';
import { NotificationRouterService } from './notification-router.service';
import { NotificationSchedulerService } from './notification-scheduler.service';

/**
 * Ikki quritish joyida ham «C» bo'lishi mumkin — xabarda joy nomi ham turadi
 * (egasi, 2026-12-15). Umumiy joyda avvalgidek faqat kod.
 */
const company = {
  id: 'co-1',
  placeAreas: {
    drying: [
      {
        id: 'soft',
        name: 'Nozik quritish',
        mode: 'required',
        layout: { rows: 3 },
      },
    ],
  },
};
const manager = {
  findOne: () => Promise.resolve(company),
  exists: () => Promise.resolve(false),
};
const recipients = {
  forWorkshop: () => Promise.resolve(['packager-1']),
  forPendingWork: () => Promise.resolve(null),
  actorById: () => Promise.resolve({ name: 'Ali', role: UserRole.WASHER }),
};
const cases: [string | null, string][] = [
  ['soft', 'Nozik quritish · C'],
  [null, 'C'],
];

describe('quritish xabarida joy nomi', () => {
  it.each(cases)('eslatma: hudud %s → «%s»', async (dryingAreaId, place) => {
    const deliverStaff = jest.fn().mockResolvedValue(undefined);
    const washedAt = new Date(Date.now() - 3 * 3_600_000);
    const item = {
      id: 'i1',
      shortId: '1-2',
      companyId: 'co-1',
      orderId: 'o1',
      serviceId: 's',
      dryingLocation: 'C',
      dryingAreaId,
      washedAt,
      dryReadyAt: new Date(Date.now() - 3_600_000),
      order: { orderNumber: 1 },
    };
    const scheduler = Object.assign(
      Object.create(NotificationSchedulerService.prototype),
      {
        itemRepo: { find: () => Promise.resolve([item]), manager },
        timings: { forCompanies: () => Promise.resolve(new Map()) },
        recipients,
        claim: () => Promise.resolve(true),
        deliverStaff,
      },
    ) as { dryingReadyReminders(): Promise<void> };
    await scheduler.dryingReadyReminders();
    const [, [sent]] = deliverStaff.mock.calls[0];
    expect(sent.body).toContain(`Quritish joyi: ${place} ·`);
    expect(sent.data).toMatchObject({ msg: 'item_dry_ready', location: place });
  });

  it.each(cases)('yuvildi: hudud %s → «%s»', async (dryingAreaId, place) => {
    const router = new NotificationRouterService(
      recipients as never,
      { findOne: () => Promise.resolve(null), manager } as never,
      { valueOf: () => Promise.resolve(0) } as never,
      { count: () => Promise.resolve(0) } as never,
    );
    const result = await router.resolve(
      {
        companyId: 'co-1',
        orderId: 'o1',
        orderItemId: 'i1',
        shortId: '1-2',
        activityType: OrderActivityType.ITEM_STATUS_CHANGED,
        fromStatus: OrderLifecycleStatus.WASHING,
        toStatus: OrderLifecycleStatus.WASHED,
        performedById: 'washer-1',
        metadata: { dryingLocation: 'C' },
      } as never,
      {
        id: 'o1',
        orderNumber: 1,
        companyId: 'co-1',
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
        items: [{ id: 'i1', shortId: '1-2', serviceId: 's', dryingAreaId }],
      } as never,
    );
    const sent = result.inApp.find((n) => n.recipientId === 'packager-1');
    expect(sent?.body).toContain(`Quritish joyi: ${place}`);
    expect(sent?.data).toMatchObject({ location: place });
  });
});

/**
 * Keyingi ish — dazmol: xabar qadoqlovchiga emas, dazmolchiga (egasi,
 * 2026-12-20). Ho'l buyumda vaqti bilan, quruq chiqqanida — darhol.
 */
describe('keyingi ish qo‘shimcha ish bo‘lsa', () => {
  const forWork = {
    ...recipients,
    forPendingWork: () => Promise.resolve({ name: 'Dazmol', ids: ['iron-1'] }),
  };
  const washedAt = new Date(Date.now() - 3_600_000);
  const schedule = async (begun: boolean) => {
    const deliverStaff = jest.fn().mockResolvedValue(undefined);
    const item = {
      id: 'i1',
      shortId: '1-2',
      companyId: 'co-1',
      orderId: 'o1',
      serviceId: 's',
      washedAt,
      dryReadyAt: new Date(Date.now() - 60_000),
      order: { orderNumber: 1 },
    };
    await (
      Object.assign(Object.create(NotificationSchedulerService.prototype), {
        itemRepo: {
          find: () => Promise.resolve([item]),
          manager: { ...manager, exists: () => Promise.resolve(begun) },
        },
        timings: { forCompanies: () => Promise.resolve(new Map()) },
        recipients: forWork,
        claim: () => Promise.resolve(true),
        deliverStaff,
      }) as { dryingReadyReminders(): Promise<void> }
    ).dryingReadyReminders();
    return deliverStaff;
  };

  it('qurigach — dazmolchiga; dazmol erta boshlangan bo‘lsa jim', async () => {
    const [, sent] = (await schedule(false)).mock.calls[0];
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      recipientId: 'iron-1',
      type: 'item_work_ready',
      data: { msg: 'item_work_dry_ready', work: 'Dazmol' },
    });
    expect(await schedule(true)).not.toHaveBeenCalled();
  });

  it.each([
    [new Date(washedAt.getTime() + 7_200_000), 'item_drying'],
    [washedAt, 'item_work_ready'],
  ])('yuvildi, quriydi %s → %s', async (dryReadyAt, msg) => {
    const router = new NotificationRouterService(
      forWork as never,
      { findOne: () => Promise.resolve(null), manager } as never,
      { valueOf: () => Promise.resolve(0) } as never,
      { count: () => Promise.resolve(0) } as never,
    );
    const { inApp } = await router.resolve(
      {
        companyId: 'co-1',
        orderId: 'o1',
        orderItemId: 'i1',
        shortId: '1-2',
        activityType: OrderActivityType.ITEM_STATUS_CHANGED,
        fromStatus: OrderLifecycleStatus.WASHING,
        toStatus: OrderLifecycleStatus.WASHED,
        performedById: 'washer-1',
        metadata: { washedAt: washedAt.toISOString() },
      } as never,
      {
        id: 'o1',
        orderNumber: 1,
        companyId: 'co-1',
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
        items: [{ id: 'i1', shortId: '1-2', serviceId: 's', dryReadyAt }],
      } as never,
    );
    expect(inApp.map((n) => [n.recipientId, n.data?.msg])).toEqual([
      ['iron-1', msg],
    ]);
    expect(inApp[0].data).toMatchObject({ work: 'Dazmol' });
  });
});
