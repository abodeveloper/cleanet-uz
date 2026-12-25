import {
  OrderActivityType,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  UserRole,
} from '../../common/enums';
import { OrderActivityEvent } from '../../common/events/order-activity.event';
import { Order } from '../../entities/order.entity';
import { NotificationRouterService } from './notification-router.service';

/** Topilmagan buyum xabarlari: havola ISHga, haydovchi esa bekorga bormaydi. */
const recipients = {
  admins: async () => ['admin-1'],
  operatorsAndAdmins: async () => ['admin-1'],
  lossResolvers: async () => ['admin-1'],
  actorById: async () => ({ name: 'Sevara', role: UserRole.OPERATOR }),
} as never;

const router = new NotificationRouterService(
  recipients,
  { findOne: async () => null } as never,
  { valueOf: async () => 0 } as never,
  { count: async () => 0 } as never,
);

const order = (statuses: OrderLifecycleStatus[]): Order =>
  ({
    id: 'order-1',
    orderNumber: 10,
    companyId: 'co-1',
    fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
    customer: { fullName: 'Otabek Yusupov' },
    deliveryDriverId: 'driver-1',
    items: statuses.map((itemStatus, i) => ({ id: `i${i}`, itemStatus })),
  }) as unknown as Order;

const event = (over: Partial<OrderActivityEvent>): OrderActivityEvent => ({
  companyId: 'co-1',
  orderId: 'order-1',
  shortId: '10-1',
  performedById: 'operator-1',
  metadata: null,
  activityType: OrderActivityType.ORDER_ITEM_LOST,
  ...over,
});

describe('topilmagan buyum xabarlari', () => {
  for (const activityType of [
    OrderActivityType.LOSS_CASE_RESOLVED,
    OrderActivityType.LOSS_CASE_REOPENED,
  ]) {
    it(`${activityType}: bosilsa ishning o‘zi ochiladi`, async () => {
      const { inApp } = await router.resolve(
        event({ activityType, metadata: { lossCaseId: 'case-1' } }),
        order([OrderLifecycleStatus.LOST]),
      );
      expect(inApp[0].data).toMatchObject({ url: '/losses/case-1' });
    });
  }

  it('yagona buyum yo‘qolsa yo‘ldagi haydovchiga «borish shart emas»', async () => {
    const { inApp, ...rest } = await router.resolve(
      event({ fromStatus: OrderLifecycleStatus.OUT_FOR_DELIVERY }),
      order([OrderLifecycleStatus.LOST]),
    );
    const driver = inApp.filter((n) => n.recipientId === 'driver-1');
    expect(driver).toHaveLength(1);
    expect(driver[0].data).toMatchObject({ msg: 'order_cancelled_field' });
    // Mijozga hech narsa ketmaydi — bu xabarni odam o'zi aytadi.
    expect(JSON.stringify(rest)).not.toContain('bekor qilindi');
  });

  it('boshqa buyum qolgan bo‘lsa haydovchi bezovta qilinmaydi', async () => {
    const { inApp } = await router.resolve(
      event({ fromStatus: OrderLifecycleStatus.OUT_FOR_DELIVERY }),
      order([OrderLifecycleStatus.LOST, OrderLifecycleStatus.OUT_FOR_DELIVERY]),
    );
    expect(inApp.some((n) => n.recipientId === 'driver-1')).toBe(false);
  });
});
