import {
  OrderActivityType,
  OrderFulfillmentMode,
  UserRole,
} from '../../common/enums';
import { OrderActivityEvent } from '../../common/events/order-activity.event';
import { Order } from '../../entities/order.entity';
import { NotificationRouterService } from './notification-router.service';

/**
 * ORDER_CLOSED bildirishnomasidagi pul raqamlari HODISADAN olinishi kerak.
 *
 * Nega: `activityLogService.log()` hodisani biznes tranzaksiyasi ICHIDA
 * yuboradi, tinglovchi esa buyurtmani boshqa ulanishdan qayta o'qiydi va
 * hali commit bo'lmagan `paid_amount` / `waived_amount` ni KO'RMAYDI.
 * Shu sababli to'liq to'langan #6 buyurtma «qarz bilan yopildi — Qarz:
 * 142 500 so'm» bo'lib chiqqan edi (ya'ni qarz = butun summa).
 */
function staleOrder(): Order {
  return {
    id: 'order-1',
    orderNumber: 6,
    companyId: 'co-1',
    fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
    customer: { fullName: 'Sardor Rahimov' },
    // Tranzaksiyagacha bo'lgan holat: to'lov ham, kechirim ham ko'rinmaydi.
    totalAmount: '142500.00',
    paidAmount: '0.00',
    waivedAmount: '0.00',
  } as unknown as Order;
}

function closedEvent(
  metadata: Record<string, unknown> | null,
): OrderActivityEvent {
  return {
    companyId: 'co-1',
    orderId: 'order-1',
    activityType: OrderActivityType.ORDER_CLOSED,
    performedById: 'driver-1',
    metadata,
  };
}

const recipients = {
  operatorsFinanceAndAdmins: async () => ['user-1'],
  actorById: async () => ({ name: 'Bekzod Ergashev', role: UserRole.DRIVER }),
} as never;

describe('ORDER_CLOSED bildirishnomasi', () => {
  const router = new NotificationRouterService(
    recipients,
    { findOne: async () => null } as never,
    { valueOf: async () => 0 } as never,
    { count: async () => 0 } as never,
  );

  it('to‘liq to‘langan buyurtma qarzli deb ko‘rsatilmaydi', async () => {
    // 142 500 = 140 000 to'lov + 2 500 kechirim → qarz yo'q.
    const result = await router.resolve(
      closedEvent({
        totalAmount: '142500.00',
        paidAmount: '140000.00',
        waivedAmount: '2500.00',
        debt: '0',
      }),
      staleOrder(),
    );
    const n = result.inApp[0];
    expect(n.data).toMatchObject({ msg: 'order_closed', amount: 142500 });
    expect(n.data).not.toHaveProperty('debt');
    expect(n.title).not.toMatch(/qarz/i);
    expect(n.body).not.toMatch(/Qarz/);
  });

  it('haqiqiy qarzda qarz summasi hodisadan olinadi', async () => {
    const result = await router.resolve(
      closedEvent({
        totalAmount: '142500.00',
        paidAmount: '100000.00',
        waivedAmount: '0.00',
        debt: '42500.00',
      }),
      staleOrder(),
    );
    const n = result.inApp[0];
    expect(n.data).toMatchObject({
      msg: 'order_closed_debt',
      amount: 142500,
      debt: 42500,
    });
    expect(n.title).toMatch(/qarz/i);
    expect(n.body).toContain('42 500');
  });

  it('metadata bo‘lmasa (eski yozuv) buyurtma qatoriga qaytadi', async () => {
    const result = await router.resolve(closedEvent(null), staleOrder());
    const n = result.inApp[0];
    expect(n.data).toMatchObject({ msg: 'order_closed_debt', debt: 142500 });
  });
});
