import {
  OrderActivityType,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  UserRole,
} from '../../common/enums';
import {
  defaultWatchPreferences,
  watchLevelForType,
} from './notification-levels';
import { NotificationRouterService } from './notification-router.service';

/**
 * Haydovchi mijozni topa olmadi — operatorsiz korxonada buni faqat rahbar hal
 * qiladi. Ilgari xabar oddiy jarayon turida ketar, rahbarda u o'chiq edi.
 */
describe('mijoz topilmadi — ofisga', () => {
  const router = new NotificationRouterService(
    {
      logisticsOffice: () => Promise.resolve(['boss']),
      operatorsAndAdmins: () => Promise.resolve(['boss']),
      actorById: () =>
        Promise.resolve({ name: 'Bekzod', role: UserRole.DRIVER }),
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
  const run = async (visitFailed: boolean) =>
    (
      await router.resolve(
        {
          companyId: 'co-1',
          orderId: 'o1',
          activityType: OrderActivityType.PICKUP_DRIVER_ASSIGNED,
          performedById: 'drv-1',
          metadata: {
            phase: 'pickup',
            released: true,
            driverId: null,
            previousDriverId: 'drv-1',
            returnReason: 'not_home',
            ...(visitFailed ? { visitFailed: true } : {}),
          },
        } as never,
        {
          id: 'o1',
          orderNumber: 12,
          companyId: 'co-1',
          status: OrderLifecycleStatus.PENDING,
          fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
          items: [],
          driverId: null,
        } as never,
      )
    ).inApp;

  it('muammo sifatida boradi — rahbar va menejerda standart holatda yoniq', async () => {
    const [n, ...rest] = await run(true);
    expect(rest).toEqual([]);
    expect(n).toMatchObject({
      recipientId: 'boss',
      type: 'logistics_visit_failed',
      title: 'Mijoz topilmadi — № 12',
      data: {
        msg: 'logistics_visit_failed',
        url: '/operations/logistics',
        returnReason: 'not_home',
      },
    });
    expect(n.body).toContain('Sabab: Mijoz uyda yo‘q');
    const level = watchLevelForType(n.type)!;
    for (const role of [UserRole.COMPANY_ADMIN, UserRole.MANAGER]) {
      expect(defaultWatchPreferences(role)[level]).toEqual({
        inApp: true,
        phone: true,
      });
    }
  });

  it('oddiy voz kechish o‘z turida qoladi', async () => {
    expect((await run(false)).map((n) => n.type)).toEqual([
      'pickup_driver_assigned',
    ]);
  });
});
