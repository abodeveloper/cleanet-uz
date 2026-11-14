import { auditChanges, formatAuditRows } from './assistant-audit-format';
import { formatVehicleDay } from './assistant-vehicle-day';

describe('nazorat jurnali matni', () => {
  it('faqat o‘zgargan maydonlar, ichma-ich obyektda aniq kalit', () => {
    expect(
      auditChanges({
        before: {
          price: 15000,
          name: 'Gilam',
          limits: { manager: 30, driver: 5 },
        },
        after: {
          price: 18000,
          name: 'Gilam',
          limits: { manager: 20, driver: 5 },
        },
      }),
    ).toEqual(['price: 15000 → 18000', 'limits.manager: 30 → 20']);
  });

  it('before/after bo‘lmasa farq yo‘q', () => {
    expect(auditChanges({ after: { a: 1 } })).toEqual([]);
    expect(auditChanges(null)).toEqual([]);
  });

  it('kim, nima va farq bitta qatorda; ko‘rsatilmaganlar soni', () => {
    const text = formatAuditRows(
      [
        {
          createdAt: '2026-11-13T08:09:00Z',
          entityType: 'service',
          action: 'update',
          actorRole: 'company_admin',
          actorName: 'Abbos Ibragimov',
          note: null,
          snapshot: { before: { price: 15000 }, after: { price: 18000 } },
        },
      ],
      3,
      'oxirgi 30 kun',
      () => '13.11.26 13:09',
    );
    expect(text).toContain('3 ta yozuv');
    expect(text).toContain(
      'Abbos Ibragimov · xizmat / narx o‘zgartirdi · price: 15000 → 18000',
    );
    expect(text).toContain('yana 2 ta');
  });
});

describe('mashina kuni matni', () => {
  const base = {
    vehicle: { name: 'Labo', plateNumber: '85A650AA' },
    date: '2026-11-13',
    distanceKm: 42.36,
    stats: { movingMinutes: 135, idleMinutes: 42, engineMinutes: 177 },
    drivers: [
      {
        driverName: 'Bekzod',
        distanceKm: 40.1,
        from: '2026-11-13T03:00:00Z',
        to: '2026-11-13T12:00:00Z',
      },
    ],
    unassignedKm: 2.2,
    trips: [
      { distanceKm: 20, maxSpeedKmh: 72 },
      { distanceKm: 22, maxSpeedKmh: 64 },
    ],
    stops: [
      {
        from: '2026-11-13T06:00:00Z',
        to: '2026-11-13T06:50:00Z',
        minutes: 50,
        engineOn: true,
      },
      {
        from: '2026-11-13T08:00:00Z',
        to: '2026-11-13T08:05:00Z',
        minutes: 5,
        engineOn: false,
      },
    ],
    events: [
      {
        kind: 'overspeed',
        at: '2026-11-13T07:00:00Z',
        speed: 20,
        detail: '60',
      },
      {
        kind: 'zoneEnter',
        at: '2026-11-13T07:10:00Z',
        speed: null,
        detail: 'Sex',
      },
    ],
    speedLimitKmh: 60,
  };
  const stamp = (iso: string) => iso.slice(11, 16);

  it('yurgan, haydovchi, uzoq to‘xtash va buzilish', () => {
    const text = formatVehicleDay(base, stamp);
    expect(text).toContain('Labo (85A650AA), 2026-11-13');
    expect(text).toContain(
      'Yurgan: 42,4 km, 2 ta safar, harakatda 2 soat 15 daqiqa',
    );
    expect(text).toContain('Dvigatel yoniq turgan (joyida): 42 daqiqa');
    expect(text).toContain('Eng yuqori tezlik: 72 km/soat (chegara 60)');
    expect(text).toContain('Bekzod 40,1 km');
    expect(text).toContain('Haydovchisiz yurilgan: 2,2 km');
    expect(text).toContain('06:00 — 50 daqiqa, dvigatel yoniq');
    expect(text).not.toContain('08:00 — 5 daqiqa');
    // m/s → km/soat; hudud hodisasi shovqin — aytilmaydi.
    expect(text).toContain('07:00 tezlik oshdi 72 km/soat');
    expect(text).not.toContain('zoneEnter');
  });

  it('harakatsiz kun — bitta jumla', () => {
    expect(
      formatVehicleDay({ ...base, distanceKm: 0, trips: [] }, stamp),
    ).toContain('harakat bo‘lmagan');
  });
});
