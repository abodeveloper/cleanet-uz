import { OrderQueryService } from './order-query.service';

/**
 * Joy xaritasi javobi korxona bergan o'rin nomlarini ham olib boradi. Ekran
 * kodlarni sxemadan o'zi yasaydi: nom kelmasa «Parda uchun» o'rniga «A»
 * chiqardi, taklif ham, bandlik soni ham yo'qolardi (2026-12-15).
 */
describe('joy xaritasida o‘rin nomlari', () => {
  const layout = {
    mode: 'linear',
    rows: 2,
    columns: 1,
    names: ['Parda uchun', ''],
    express: [],
    kinds: { 'Parda uchun': ['Parda'] },
  };
  const qb: Record<string, unknown> = new Proxy(
    {},
    {
      get: (_, key) =>
        key === 'getRawMany'
          ? () =>
              Promise.resolve([
                { slot: 'parda uchun', rack: 'parda uchun', count: '2' },
              ])
          : () => qb,
    },
  );
  const service = Object.assign(Object.create(OrderQueryService.prototype), {
    tenantService: { requireCompanyId: () => 'c1' },
    itemRepo: { createQueryBuilder: () => qb },
    companyFieldRules: {
      stageArea: () => Promise.resolve({ id: 'n', name: 'Nozik', layout }),
      warehouseLayout: () => Promise.resolve(layout),
    },
  }) as OrderQueryService;

  it.each([
    'getIntakeLocations',
    'getDryingLocations',
    'getPackagingRacks',
    'getWarehouseLocations',
  ] as const)('%s', async (method) => {
    const map = await service[method]();
    expect(map.names).toEqual(['Parda uchun', '']);
    expect(map.slots).toEqual([
      { code: 'Parda uchun', itemCount: 2 },
      { code: 'B', itemCount: 0 },
    ]);
    expect(map.outside).toEqual([]);
  });
});
