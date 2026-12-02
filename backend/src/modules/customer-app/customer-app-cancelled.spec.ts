import { CustomerAppService } from './customer-app.service';

/** Buyumsiz bekor qilingan buyurtma — so'rovdagi xizmatlar va manzil (2026-12-02). */
function service(request: unknown) {
  const svc = Object.create(CustomerAppService.prototype) as Record<
    string,
    unknown
  >;
  svc.orderRepo = {
    manager: {
      getRepository: () => ({ findOne: () => Promise.resolve(request) }),
    },
  };
  return svc as unknown as {
    requestedFor(
      companyId: string,
      order: unknown,
    ): Promise<{ services: string[]; address: string | null } | null>;
  };
}

it('so‘rovdagi xizmatlar (miqdori bilan) va buyurtma manzili', async () => {
  const r = await service({
    services: [
      { id: 's', name: 'Gilam yuvish', detail: '2 ta' },
      { id: 'k', name: 'Ko‘rpa' },
    ],
    addressText: 'Eski manzil',
  }).requestedFor('co', { id: 'o', serviceAddress: 'Chilonzor 9' });
  expect(r).toEqual({
    services: ['Gilam yuvish · 2 ta', 'Ko‘rpa'],
    address: 'Chilonzor 9',
  });
});

it('buyurtmada manzil yo‘q — so‘rovdagisi; hech narsa yo‘q — null', async () => {
  expect(
    await service({ services: [], addressText: 'Yunusobod' }).requestedFor(
      'co',
      { id: 'o', serviceAddress: null },
    ),
  ).toEqual({
    services: [],
    address: 'Yunusobod',
  });
  expect(
    await service(null).requestedFor('co', { id: 'o', serviceAddress: null }),
  ).toBeNull();
});
