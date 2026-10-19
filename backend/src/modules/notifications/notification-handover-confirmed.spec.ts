import {
  OrderFulfillmentMode,
  OrderActivityType,
  PaymentMethod,
  UserRole,
} from '../../common/enums';
import { OrderActivityEvent } from '../../common/events/order-activity.event';
import { Order } from '../../entities/order.entity';
import { NotificationRouterService } from './notification-router.service';

function orderStub(): Order {
  return {
    id: 'order-1',
    orderNumber: 24,
    companyId: 'co-1',
    fulfillmentMode: OrderFulfillmentMode.ON_SITE,
  } as Order;
}

function event(
  method: PaymentMethod,
  amount: string,
): OrderActivityEvent {
  return {
    companyId: 'co-1',
    orderId: 'order-1',
    activityType: OrderActivityType.PAYMENT_HANDOVER_CONFIRMED,
    metadata: {
      paymentMethod: method,
      amount,
      collectedById: 'washer-1',
    },
  };
}

describe('PAYMENT_HANDOVER_CONFIRMED bildirishnomasi', () => {
  const router = new NotificationRouterService(
    {} as never,
    { findOne: async () => null } as never,
    // Quritish muddati sozlanmagan korxona (0 soat).
    { valueOf: async () => 0 } as never,
    { count: async () => 0 } as never,
  );

  it('Click tasdig‘ida digital msg, usul va summa bor — naqd matniga tushmasin', async () => {
    const result = await router.resolve(
      event(PaymentMethod.CLICK, '20000'),
      orderStub(),
    );
    const n = result.inApp[0];
    expect(n).toBeDefined();
    // `method` XOM kod bo'lib ketadi — frontend uni o'z tilida yozadi.
    expect(n.data).toMatchObject({
      msg: 'payment_handover_confirmed_digital',
      method: 'click',
      amount: '20000',
    });
    expect(n.title).toContain('Click');
    expect(n.title).toContain('20 000');
    expect(n.title).not.toMatch(/naqd/i);
  });

  it('naqd tasdig‘ida cash msg va summa bor', async () => {
    const result = await router.resolve(
      event(PaymentMethod.CASH, '124000'),
      orderStub(),
    );
    const n = result.inApp[0];
    expect(n.data).toMatchObject({
      msg: 'payment_handover_confirmed_cash',
      amount: '124000',
    });
    expect(n.title).toMatch(/naqd/i);
    expect(n.title).toContain('124 000');
  });

  it('qisman tasdiq (partial) — alohida confirmed xabar chiqmasin', async () => {
    const e = event(PaymentMethod.CLICK, '30000');
    e.metadata = { ...e.metadata, partial: true, shortfall: '20000' };
    const result = await router.resolve(e, orderStub());
    expect(result.inApp).toHaveLength(0);
  });
});

describe('PAYMENT_HANDOVER_REJECTED bildirishnomasi', () => {
  const router = new NotificationRouterService(
    {
      actorById: async () => ({ name: 'Aziz Karimov', role: UserRole.CASHIER }),
    } as never,
    { findOne: async () => null } as never,
    { valueOf: async () => 0 } as never,
    { count: async () => 0 } as never,
  );

  function rejectEvent(
    extras: Record<string, unknown>,
  ): OrderActivityEvent {
    return {
      companyId: 'co-1',
      orderId: 'order-1',
      activityType: OrderActivityType.PAYMENT_HANDOVER_REJECTED,
      performedById: 'cashier-1',
      metadata: {
        paymentMethod: PaymentMethod.CLICK,
        claimedAmount: '50000',
        verifiedAmount: '30000',
        amount: '20000',
        shortfall: '20000',
        collectedById: 'driver-1',
        note: 'Chekda yo‘q',
        ...extras,
      },
    };
  }

  it('firibgarlik — hisobdan jarima, claimed/verified bor', async () => {
    const result = await router.resolve(
      rejectEvent({ chargeEmployee: true }),
      orderStub(),
    );
    const n = result.inApp[0];
    expect(n).toBeDefined();
    expect(n.data).toMatchObject({
      msg: 'payment_handover_rejected_penalty',
      method: 'click',
      amount: '20000',
      claimed: '50000',
      verified: '30000',
      rejectReason: 'Chekda yo‘q',
    });
    expect(n.title).toMatch(/jarima/i);
    expect(n.title).toContain('20 000');
    expect(n.body).toContain('Yozilgan');
    expect(n.body).toContain('Tasdiqlangan');
    expect(n.body).toMatch(/hisobingizdan/i);
  });

  it('kam to‘lov — mijoz qarzi, jarima msg emas', async () => {
    const result = await router.resolve(
      rejectEvent({ chargeEmployee: false, verifiedAmount: '0.00' }),
      orderStub(),
    );
    const n = result.inApp[0];
    expect(n.data).toMatchObject({
      msg: 'payment_handover_rejected_debt',
      verified: '0.00',
    });
    expect(n.title).toMatch(/mijoz qarz/i);
    expect(n.title).not.toMatch(/hisobingizdan/i);
  });
});

describe('bildirishnoma tanasi', () => {
  const router = new NotificationRouterService(
    {
      actorById: async () => ({ name: 'Aziz Karimov', role: UserRole.CASHIER }),
    } as never,
    { findOne: async () => null } as never,
    // Quritish muddati sozlanmagan korxona (0 soat).
    { valueOf: async () => 0 } as never,
    { count: async () => 0 } as never,
  );

  it('kim tasdiqlagani — lavozim + ism bilan yoziladi', async () => {
    const e = event(PaymentMethod.CASH, '50000');
    e.performedById = 'cashier-1';
    const result = await router.resolve(e, orderStub());
    const n = result.inApp[0];
    expect(n.body).toContain('Kassir Aziz Karimov');
    expect(n.data).toMatchObject({
      actorRole: UserRole.CASHIER,
      actorName: 'Aziz Karimov',
    });
  });
});
