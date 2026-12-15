import { OrderLifecycleStatus, UserRole } from '../../common/enums';
import { OrderQueryService } from './order-query.service';

/**
 * Haydovchi kartasi operator yozganini KO'RISHI shart: «Haydovchiga izoh»
 * formada bor, kartada joyi bor edi, lekin ro'yxat uni yubormasdi (2026-12-08).
 */
it('haydovchi ro‘yxatida izohlar va qo‘shimcha xizmatlar bor', async () => {
  const order = {
    id: 'o1',
    orderNumber: 41,
    status: OrderLifecycleStatus.PENDING,
    notes: 'Umumiy izoh',
    driverNote: 'Eshik kodi 45',
    deliveryNotes: 'Kechqurun',
    serviceAddons: [{ serviceId: 's', addonId: 'a', name: 'Yig‘ib olish', price: '2000.00', leg: 'pickup' }],
    driverId: 'd1',
    items: [],
    payments: [],
    customer: { id: 'c', fullName: 'Ali', phoneNumber: '+998901112233' },
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  // So'rov quruvchi bu testning mavzusi emas — har metod o'zini qaytaradi.
  const qb: unknown = new Proxy(
    {},
    {
      get: (_, key) =>
        key === 'then'
          ? undefined
          : key === 'getManyAndCount'
            ? () => Promise.resolve([[order], 1])
            : () => qb,
    },
  );
  const svc = Object.assign(Object.create(OrderQueryService.prototype), {
    tenantService: { requireCompanyId: () => 'co' },
    orderRepo: { createQueryBuilder: () => qb },
    dataSource: { manager: { findOne: () => Promise.resolve(null) } },
    arrivalsFor: () => Promise.resolve(new Map()),
    clickPaymentUrlBuilder: () => Promise.resolve(() => null),
  }) as OrderQueryService;
  const res = await svc.findMyDriverTasks(
    { userId: 'd1', role: UserRole.DRIVER } as never,
    { phase: 'pickup', stage: 'assigned' } as never,
  );
  expect(res.data[0]).toMatchObject({
    notes: 'Umumiy izoh',
    driverNote: 'Eshik kodi 45',
    deliveryNotes: 'Kechqurun',
    serviceAddons: order.serviceAddons,
  });
});
