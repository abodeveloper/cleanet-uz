import {
  OrderActivityType,
  OrderFulfillmentMode,
  UserRole,
} from '../../common/enums';
import { OrderActivityEvent } from '../../common/events/order-activity.event';
import { Order } from '../../entities/order.entity';
import { NotificationRouterService } from './notification-router.service';

function orderStub(): Order {
  return {
    id: 'order-1',
    orderNumber: 142,
    companyId: 'co-1',
    fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
    customer: { fullName: 'Nodira Yusupova' },
  } as Order;
}

describe('kechish bildirishnomalari', () => {
  const recipients = {
    financeStaffAndAdmins: async () => ['admin-1', 'cashier-1'],
    actorById: async () => ({
      name: 'Bekzod Ergashev',
      role: UserRole.DRIVER,
    }),
  };

  const router = new NotificationRouterService(
    recipients as never,
    { findOne: async () => null } as never,
    { valueOf: async () => 0 } as never,
    { count: async () => 0 } as never,
  );

  it('WAIVER_REQUESTED — kassir va rahbarga', async () => {
    const event: OrderActivityEvent = {
      companyId: 'co-1',
      orderId: 'order-1',
      activityType: OrderActivityType.WAIVER_REQUESTED,
      performedById: 'driver-1',
      performedByRole: UserRole.DRIVER,
      metadata: {
        amount: '25000.00',
        reason: 'Mijoz rad etdi',
        requestId: 'req-1',
      },
    };

    const result = await router.resolve(event, orderStub());
    expect(result.inApp.map((n) => n.recipientId).sort()).toEqual([
      'admin-1',
      'cashier-1',
    ]);
    expect(result.inApp[0]?.data).toMatchObject({
      msg: 'waiver_requested',
      amount: '25000.00',
      reason: 'Mijoz rad etdi',
    });
    expect(result.inApp[0]?.title).toContain('kechish');
  });

  it('WAIVER_APPROVED — so‘rov yuborgan xodimga', async () => {
    const approveRouter = new NotificationRouterService(
      {
        ...recipients,
        actorById: async () => ({
          name: 'Sevara Karimova',
          role: UserRole.CASHIER,
        }),
      } as never,
      { findOne: async () => null } as never,
      { valueOf: async () => 0 } as never,
      { count: async () => 0 } as never,
    );

    const event: OrderActivityEvent = {
      companyId: 'co-1',
      orderId: 'order-1',
      activityType: OrderActivityType.WAIVER_APPROVED,
      performedById: 'cashier-1',
      performedByRole: UserRole.CASHIER,
      metadata: {
        amount: '25000.00',
        requestId: 'req-1',
        requestedById: 'driver-1',
      },
    };

    const result = await approveRouter.resolve(event, orderStub());
    expect(result.inApp).toHaveLength(1);
    expect(result.inApp[0]?.recipientId).toBe('driver-1');
    expect(result.inApp[0]?.data).toMatchObject({
      msg: 'waiver_approved',
      amount: '25000.00',
    });
    expect(result.inApp[0]?.title).toContain('tasdiqlandi');
  });

  it('WAIVER_REJECTED — jarima xabari haydovchiga', async () => {
    const event: OrderActivityEvent = {
      companyId: 'co-1',
      orderId: 'order-1',
      activityType: OrderActivityType.WAIVER_REJECTED,
      performedById: 'cashier-1',
      performedByRole: UserRole.CASHIER,
      metadata: {
        amount: '25000.00',
        requestId: 'req-1',
        requestedById: 'driver-1',
        rejectReason: 'Asos yetarli emas',
      },
    };

    const result = await router.resolve(event, orderStub());
    expect(result.inApp).toHaveLength(1);
    expect(result.inApp[0]?.recipientId).toBe('driver-1');
    expect(result.inApp[0]?.data).toMatchObject({
      msg: 'waiver_rejected',
      rejectReason: 'Asos yetarli emas',
    });
    expect(result.inApp[0]?.title).toContain('jarima');
  });

  it('AMOUNT_WAIVED + requestId — takror xabar yuborilmaydi', async () => {
    const event: OrderActivityEvent = {
      companyId: 'co-1',
      orderId: 'order-1',
      activityType: OrderActivityType.AMOUNT_WAIVED,
      performedById: 'cashier-1',
      performedByRole: UserRole.CASHIER,
      metadata: {
        amount: '25000.00',
        requestId: 'req-1',
      },
    };

    const result = await router.resolve(event, orderStub());
    expect(result.inApp).toHaveLength(0);
  });
});
