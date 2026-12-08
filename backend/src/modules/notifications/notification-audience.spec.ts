import {
  OrderActivityType,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderType,
  UserRole,
} from '../../common/enums';
import { OrderActivityEvent } from '../../common/events/order-activity.event';
import { Order } from '../../entities/order.entity';
import { NotificationRouterService } from './notification-router.service';

/**
 * Bitta hodisa ikki xil auditoriyaga boradi: ishni BAJARADIGAN xodim va uni
 * NAZORAT qiladigan operator/rahbar. Matn ham ikki xil bo'lishi kerak.
 *
 * Nega kerak: «Tezkor buyurtma hali olinmadi — O'zingizga oling» xabari
 * rahbarning ekranida turardi, holbuki rahbar buyurtmani olmaydi — u faqat
 * haydovchi tayinlaydi. Buyruq noto'g'ri odamga ketsa, xabar shovqinga
 * aylanadi va o'qilmay qoladi.
 */
function orderStub(): Order {
  return {
    id: 'order-1',
    orderNumber: 12,
    companyId: 'co-1',
    fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
    status: OrderLifecycleStatus.QUEUED,
    orderType: OrderType.STANDARD,
    isUrgent: false,
    items: [{ workerId: 'washer-1' }],
  } as unknown as Order;
}

function urgentEvent(): OrderActivityEvent {
  return {
    companyId: 'co-1',
    orderId: 'order-1',
    activityType: OrderActivityType.ORDER_MARKED_URGENT,
    performedById: 'operator-1',
    metadata: {
      changes: { isUrgent: { from: false, to: true } },
      note: 'mijoz shoshilmoqda',
    },
  };
}

const recipients = {
  operatorsAndAdmins: async () => ['operator-1', 'admin-1'],
  byRole: async () => ['washer-1'],
  forWorkshop: async () => ['washer-1'],
  forPendingWork: async () => null,
  intakeReceivers: async () => ['packager-1'],
  warehouseReceivers: async () => ['warehouse-1'],
  actorById: async () => ({ name: 'Aziz Karimov', role: UserRole.OPERATOR }),
} as never;

describe('bildirishnoma auditoriyasi', () => {
  const router = new NotificationRouterService(
    recipients,
    { findOne: async () => null } as never,
    { valueOf: async () => 0 } as never,
    { count: async () => 0 } as never,
  );

  it('shoshilinchga olinganda ishchi va nazoratchi boshqa matn oladi', async () => {
    const result = await router.resolve(urgentEvent(), orderStub());

    const worker = result.inApp.find((n) => n.recipientId === 'washer-1');
    const admin = result.inApp.find((n) => n.recipientId === 'admin-1');
    expect(worker).toBeDefined();
    expect(admin).toBeDefined();

    // Ishchiga — buyruq.
    expect(worker!.data).toMatchObject({ msg: 'order_marked_urgent' });
    expect(worker!.body).toMatch(/Birinchi navbatda tugating/);

    // Nazoratchiga — faqat xabar, buyruqsiz.
    expect(admin!.data).toMatchObject({
      msg: 'order_marked_urgent_watch',
    });
    expect(admin!.body).not.toMatch(/qiling|tugating|oling/i);
  });

  it('o‘zgartirgan xodimning o‘ziga takroriy xabar ketmaydi', async () => {
    const result = await router.resolve(urgentEvent(), orderStub());
    const own = result.inApp.filter((n) => n.recipientId === 'operator-1');
    expect(own).toEqual([]);
  });

  it('sexga qabul bosqichida shoshilinch — qabul qiluvchilarga boradi', async () => {
    const order = {
      ...orderStub(),
      status: OrderLifecycleStatus.PENDING_INTAKE,
      items: [],
    } as Order;
    const result = await router.resolve(urgentEvent(), order);

    const packager = result.inApp.find((n) => n.recipientId === 'packager-1');
    expect(packager).toBeDefined();
    expect(packager!.data).toMatchObject({ msg: 'order_marked_urgent' });
  });
});
