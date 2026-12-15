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
const manager = { findOne: () => Promise.resolve(company) };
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
