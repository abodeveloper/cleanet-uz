import {
  OrderActivityType,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  UserRole,
} from '../../common/enums';
import { NotificationRouterService } from './notification-router.service';

/**
 * Ofis olib kelish yoki tashrif vaqtini o'zgartirsa, BORADIGAN odam ham
 * biladi. Ilgari faqat mijozga aytilardi va haydovchi eski vaqtga borardi.
 */
describe('vaqt o‘zgardi — boradigan xodimga', () => {
  const router = new NotificationRouterService(
    {
      actorById: () =>
        Promise.resolve({ name: 'Jasur', role: UserRole.OPERATOR }),
    } as never,
    {
      findOne: () => Promise.resolve(null),
      manager: {
        findOne: () => Promise.resolve({ id: 'co-1' }),
        exists: () => Promise.resolve(false),
      },
    } as never,
    { valueOf: () => Promise.resolve(0) } as never,
    { count: () => Promise.resolve(0) } as never,
  );
  const at = new Date('2026-12-25T10:00:00Z');
  const run = async (changes: object, over: object = {}, by = 'op-1') => {
    const result = await router.resolve(
      {
        companyId: 'co-1',
        orderId: 'o1',
        activityType: OrderActivityType.ORDER_UPDATED,
        performedById: by,
        metadata: { changes },
      } as never,
      {
        id: 'o1',
        orderNumber: 12,
        companyId: 'co-1',
        status: OrderLifecycleStatus.PENDING,
        fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
        items: [],
        driverId: 'drv-1',
        pickupScheduledAt: at,
        pickupWindowKind: 'exact',
        ...over,
      } as never,
    );
    return result.inApp.map((n) => [n.recipientId, n.type]);
  };
  const pickup = { pickupWindow: { from: 'a', to: 'b' } };

  it('haydovchi va joyida yuvuvchi', async () => {
    expect(await run(pickup)).toEqual([['drv-1', 'pickup_rescheduled']]);
    expect(
      await run(
        { onSiteScheduledAt: { from: 'a', to: 'b' } },
        {
          fulfillmentMode: OrderFulfillmentMode.ON_SITE,
          onSiteWasherId: 'w-1',
          onSiteScheduledAt: at,
        },
      ),
    ).toEqual([['w-1', 'on_site_rescheduled']]);
  });

  it('boshqa maydon, biriktirilmagan, olib bo‘lingan — xabar yo‘q', async () => {
    expect(await run({ notes: { from: 'a', to: 'b' } })).toEqual([]);
    expect(await run(pickup, { driverId: null })).toEqual([]);
    expect(await run(pickup, { pickedUpAt: at })).toEqual([]);
    expect(await run(pickup, {}, 'drv-1')).toEqual([]);
  });
});
