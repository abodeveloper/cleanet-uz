import { join } from 'path';
import { DataSource } from 'typeorm';
import { TenantService } from '../../common/services/tenant.service';
import { OrderLifecycleStatus, UserRole } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { startDriverDuty } from '../driver-tracking/driver-duty';
import { OrderDispatchService } from './order-dispatch.service';
import { TenantContext } from '../../common/context/tenant.context';
import { DriverRouteService } from '../orders/driver-route.service';
import { OrderIntakeService } from '../orders/order-intake.service';

/**
 * Avtomatik taqsimlash — haqiqiy Postgres bilan. Sof qoidalar
 * (`dispatch-rules.spec.ts`) alohida sinaladi; bu yerda SERVISNING o'zi:
 * navbat so'rovi, haydovchi konteksti, bloklash va qaytarib olish SQL'i.
 * Yo'l hisobi va tayinlash servislari — stub (o'z testlari bor): tayinlash
 * stub'i bazaga haydovchini yozadi, shuning uchun keyingi tik haqiqiy
 * holatni ko'radi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_dispatch`,
};

const COMPANY = '11111111-1111-1111-1111-111111111111';
const CUSTOMER = '55555555-5555-5555-5555-555555555555';
const DRIVER_A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const DRIVER_B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

let ds: DataSource;
let service: OrderDispatchService;
/** Yo'l xizmati javob bermagandek (taxminiy hisob). */
let routeApprox = false;

/**
 * Test soati — Toshkent kunining 12:00 i (07:00 UTC). Haqiqiy soat ishlatilsa
 * test tunda yiqilardi: 00:00–04:00 kechagi reys kunining davomi
 * (`isNightHours`), servis esa `tick(now)` dan tashqari ichida ham
 * `new Date()` o'qiydi. Shuning uchun faqat `Date` soxtalanadi — taymerlar
 * haqiqiy qoladi (pg ulanishi, TypeORM ularga tayanadi). Rad etilgan: har
 * chaqiruvga `now` uzatish — servisning ichki `new Date()` larini qamramaydi.
 */
const NOON = new Date(
  `${new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10)}T07:00:00Z`,
);
let orderNumber = 0;

async function ensureTestDatabase(): Promise<void> {
  const adminDs = new DataSource({ type: 'postgres', ...DB, database: 'postgres' });
  await adminDs.initialize();
  const exists = await adminDs.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB.database]);
  if (exists.length === 0) await adminDs.query(`CREATE DATABASE "${DB.database}"`);
  await adminDs.destroy();
}

beforeAll(async () => {
  jest.useFakeTimers({
    now: NOON,
    doNotFake: [
      'nextTick',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
      'queueMicrotask',
      'hrtime',
      'performance',
    ],
  });
  await ensureTestDatabase();
  ds = new DataSource({
    type: 'postgres',
    ...DB,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();

  const assign = (column: string, sourceColumn: string) =>
    async (id: string, driverId: string | null, source?: string) => {
      await ds.query(
        `UPDATE orders SET ${column} = $2, ${sourceColumn} = $3, dispatch_block = NULL WHERE id = $1`,
        [id, driverId, driverId ? (source ?? null) : null],
      );
    };
  const assignPickup = assign('driver_id', 'pickup_assign_source');
  const assignDelivery = assign('delivery_driver_id', 'delivery_assign_source');

  service = new OrderDispatchService(
    ds,
    new TenantService(),
    {
      assignDriver: (id: string, dto: { driverId: string | null }, _u: unknown, o?: { source?: string }) =>
        assignPickup(id, dto.driverId, o?.source),
    } as never,
    {
      assignDeliveryDriver: (
        id: string,
        dto: { deliveryDriverId: string | null },
        _u: unknown,
        o?: { source?: string },
      ) => assignDelivery(id, dto.deliveryDriverId, o?.source),
    } as never,
    {
      stopsFor: (_c: string, _d: string, extra?: { pickups?: unknown[]; held?: unknown[] }) =>
        Promise.resolve({ stops: extra?.pickups ?? extra?.held ?? [], mode: 'mixed' }),
    } as never,
    {
      warm: () => Promise.resolve(),
      routeCost: (_c: string, _d: string, stops: unknown[]) =>
        Promise.resolve({
          km: stops.length * 3,
          drive: stops.length * 10,
          late: [],
          lateMin: 0,
          approx: routeApprox && stops.length > 0,
        }),
    } as never,
    { assertCanWork: () => Promise.resolve(undefined) } as never,
    { deliver: () => Promise.resolve(undefined) } as never,
    { operatorsAndAdmins: () => Promise.resolve([]), actorById: () => Promise.resolve({}) } as never,
    {} as never,
  );

  await ds.getRepository(Company).save(
    ds.getRepository(Company).create({
      id: COMPANY,
      name: 'Test',
      // Borish vaqti butun kun — test soatga bog'liq bo'lmasin.
      dispatchRules: { mode: 'auto', offersFrom: '00:00', from: '00:00', to: '00:00' },
    } as never),
  );
  const users = ds.getRepository(User);
  await users.save(
    [DRIVER_A, DRIVER_B].map((id, i) =>
      users.create({
        id,
        companyId: COMPANY,
        fullName: `Haydovchi ${i + 1}`,
        phone: `+99890000010${i}`,
        passwordHash: 'x',
        role: UserRole.DRIVER,
      }),
    ),
  );
  await ds.getRepository(Customer).save(
    ds.getRepository(Customer).create({
      id: CUSTOMER,
      companyId: COMPANY,
      fullName: 'Mijoz',
      phoneNumber: '+998911111111',
    }),
  );
});

afterAll(async () => {
  jest.useRealTimers();
  if (ds?.isInitialized) await ds.destroy();
});

beforeEach(async () => {
  routeApprox = false;
  await ds.query('DELETE FROM order_driver_returns');
  await ds.query('DELETE FROM orders');
  await ds.query('DELETE FROM driver_duty_days');
});

/** Navbatdagi olib kelish: «… gacha» oralig'i — kun va soatga bog'liq emas. */
async function pickup(opts: {
  pin?: boolean;
  driverId?: string;
  source?: string;
  hoursLeft?: number;
  timed?: boolean;
  /** Nuqta manbasi (`search`/`map` — taxminiy). */
  pinSource?: string;
}): Promise<string> {
  orderNumber += 1;
  const now = Date.now();
  const timed = opts.timed !== false;
  const repo = ds.getRepository(Order);
  const saved = await repo.save(
    repo.create({
      companyId: COMPANY,
      orderNumber,
      customerId: CUSTOMER,
      status: OrderLifecycleStatus.PENDING,
      subtotalAmount: '0.00',
      totalAmount: '0.00',
      paidAmount: '0.00',
      driverId: opts.driverId ?? null,
      pickupAssignSource: opts.driverId ? (opts.source ?? null) : null,
      pickupScheduledAt: timed ? new Date(now - 60_000) : null,
      pickupWindowEnd: timed ? new Date(now + (opts.hoursLeft ?? 3) * 3600_000) : null,
      pickupWindowKind: timed ? 'until' : null,
      serviceLocationLat: opts.pin === false ? null : '41.3000000',
      serviceLocationLng: opts.pin === false ? null : '69.2500000',
      servicePinSource: opts.pinSource ?? null,
    } as never),
  );
  return (saved as unknown as Order).id;
}

const row = async (id: string) =>
  (
    await ds.query(
      'SELECT driver_id, pickup_assign_source AS source, dispatch_block AS block FROM orders WHERE id = $1',
      [id],
    )
  )[0] as { driver_id: string | null; source: string | null; block: string | null };

const onDuty = (driverId: string) =>
  startDriverDuty(ds.manager, COMPANY, driverId, new Date(Date.now() - 3600_000), 'button');

describe('avtomatik taqsimlash — navbat', () => {
  it('ishdagi haydovchiga beradi va manbani «auto» deb yozadi', async () => {
    await onDuty(DRIVER_A);
    const id = await pickup({});
    const res = await service.tick(COMPANY);
    expect(res.assigned).toBe(1);
    expect(await row(id)).toMatchObject({ driver_id: DRIVER_A, source: 'auto', block: null });
  });

  it('ish kunini boshlamagan haydovchiga bermaydi — sababi yoziladi', async () => {
    const id = await pickup({});
    await service.tick(COMPANY);
    expect(await row(id)).toMatchObject({ driver_id: null, block: 'no_driver' });
  });

  it('xaritasiz manzil — berilmaydi, «no_location»', async () => {
    await onDuty(DRIVER_A);
    const id = await pickup({ pin: false });
    await service.tick(COMPANY);
    expect(await row(id)).toMatchObject({ driver_id: null, block: 'no_location' });
  });

  it('yo‘l xizmati javob bermasa — berilmaydi, «no_route»', async () => {
    await onDuty(DRIVER_A);
    routeApprox = true;
    const id = await pickup({});
    const res = await service.tick(COMPANY);
    expect(res.assigned).toBe(0);
    expect(await row(id)).toMatchObject({ driver_id: null, block: 'no_route' });
  });

  it('«oldinda N ta» chegarasidan ortiq bermaydi', async () => {
    await onDuty(DRIVER_A);
    await ds.query(`UPDATE companies SET dispatch_rules = dispatch_rules || '{"pickupAhead": 2}' WHERE id = $1`, [
      COMPANY,
    ]);
    const ids = [await pickup({}), await pickup({}), await pickup({})];
    const res = await service.tick(COMPANY);
    await ds.query(`UPDATE companies SET dispatch_rules = dispatch_rules - 'pickupAhead' WHERE id = $1`, [COMPANY]);
    expect(res.assigned).toBe(2);
    expect((await row(ids[2])).block).toBe('busy');
  });

  it('berib bo‘lmaydigan 20 ta buyurtma keyingisini TO‘SMAYDI', async () => {
    await onDuty(DRIVER_A);
    // Muddati yaqinroq, lekin xaritasiz — navbat boshida turadi.
    for (let i = 0; i < 20; i += 1) await pickup({ pin: false, hoursLeft: 1 });
    const good = await pickup({ hoursLeft: 5 });
    await service.tick(COMPANY);
    await service.tick(COMPANY);
    expect((await row(good)).driver_id).toBe(DRIVER_A);
  });
});

describe('«Tavsiya bo‘yicha berish» — reja', () => {
  const plan = (ids: string[]) =>
    TenantContext.run({ companyId: COMPANY, userId: 'op', role: UserRole.OPERATOR }, () =>
      service.plan(ids.map((id) => ({ id, leg: 'pickup' as const }))),
    );

  it('hech narsa yozilmaydi, ishlar haydovchilarga bo‘linadi', async () => {
    await onDuty(DRIVER_A);
    await onDuty(DRIVER_B);
    const ids = [await pickup({}), await pickup({}), await pickup({}), await pickup({})];
    const rows = await plan(ids);
    expect(rows.map((r) => r.driver?.id).sort()).toEqual([DRIVER_A, DRIVER_A, DRIVER_B, DRIVER_B]);
    for (const id of ids) expect(await row(id)).toMatchObject({ driver_id: null, block: null });
  });

  it('haydovchi topilmagani yashirilmaydi, berib bo‘lingani rejaga kirmaydi', async () => {
    await onDuty(DRIVER_A);
    const noPin = await pickup({ pin: false });
    const taken = await pickup({ driverId: DRIVER_B, source: 'manual' });
    const rows = await plan([noPin, taken]);
    expect(rows).toEqual([
      expect.objectContaining({ orderId: noPin, driver: null, block: 'no_location' }),
    ]);
  });
});

describe('avtomatik taqsimlash — ishda yo‘q haydovchidan qaytarib olish', () => {
  // Kun o'rtasi (Toshkent 12:00): «kelmadi» chegarasi (00:00 + 1 soat) o'tgan.
  const noon = NOON;

  it('tizim bergani qaytadi; o‘zi olgani va dispetcher bergani qoladi', async () => {
    const auto = await pickup({ driverId: DRIVER_B, source: 'auto', timed: false });
    const claim = await pickup({ driverId: DRIVER_B, source: 'claim', timed: false });
    const manual = await pickup({ driverId: DRIVER_B, source: 'manual', timed: false });
    const res = await service.tick(COMPANY, noon);
    expect(res.reclaimed).toBe(1);
    expect((await row(auto)).driver_id).toBeNull();
    expect((await row(claim)).driver_id).toBe(DRIVER_B);
    expect((await row(manual)).driver_id).toBe(DRIVER_B);
  });

  it('ish kunini tugatgan haydovchining o‘zi olgani ham qaytadi', async () => {
    await startDriverDuty(ds.manager, COMPANY, DRIVER_B, new Date(noon.getTime() - 3 * 3600_000), 'button');
    await ds.query(`UPDATE driver_duty_days SET ended_at = $2, end_source = 'button' WHERE user_id = $1`, [
      DRIVER_B,
      new Date(noon.getTime() - 3600_000),
    ]);
    const claim = await pickup({ driverId: DRIVER_B, source: 'claim', timed: false });
    const res = await service.tick(COMPANY, noon);
    expect(res.reclaimed).toBe(1);
    expect((await row(claim)).driver_id).toBeNull();
  });

  it('ishdagi haydovchidan olinmaydi', async () => {
    await startDriverDuty(ds.manager, COMPANY, DRIVER_B, new Date(noon.getTime() - 3600_000), 'button');
    const auto = await pickup({ driverId: DRIVER_B, source: 'auto', timed: false });
    const res = await service.tick(COMPANY, noon);
    expect(res.reclaimed).toBe(0);
    expect((await row(auto)).driver_id).toBe(DRIVER_B);
  });
});

describe('gibrid reys — taxminiy nuqtali olib kelish', () => {
  it('tizim uni yo‘l bo‘yicha emas, ish yuki bo‘yicha beradi', async () => {
    await onDuty(DRIVER_A);
    await onDuty(DRIVER_B);
    // A da allaqachon 2 ta ochiq olib kelish bor (dispetcher bergan).
    await pickup({ driverId: DRIVER_A, source: 'manual', timed: false });
    await pickup({ driverId: DRIVER_A, source: 'manual', timed: false });
    // Taxminiy nuqtada yo'l hisobi ishlamaydi — xizmat «javob bermasa» ham.
    routeApprox = true;
    const id = await pickup({ pinSource: 'search' });
    const res = await service.tick(COMPANY);
    expect(res.assigned).toBe(1);
    expect(await row(id)).toMatchObject({ driver_id: DRIVER_B, source: 'auto', block: null });
  });

  it('reysda turmaydi — alohida «loose» ro‘yxatda, aniq nuqtalisi reysda', async () => {
    const exact = await pickup({ driverId: DRIVER_A, source: 'manual', pinSource: 'field' });
    const approx = await pickup({ driverId: DRIVER_A, source: 'manual', pinSource: 'map' });
    const noPin = await pickup({ driverId: DRIVER_A, source: 'manual', pin: false });
    // Haqiqiy so'rov (`pickupRouteStops`) — faqat u ishlatadigan ikki maydon bilan.
    const intake = Object.assign(Object.create(OrderIntakeService.prototype) as OrderIntakeService, {
      dataSource: ds,
      orderRepo: ds.getRepository(Order),
    });
    const route = new DriverRouteService(
      ds,
      new TenantService(),
      intake,
      {
        deliveryRouteStops: () => Promise.resolve([]),
        heldDeliveryRouteStops: () => Promise.resolve([]),
      } as never,
      {
        plan: (_c: string, _d: string, stops: { id: string }[]) =>
          Promise.resolve({ orderedIds: stops.map((x) => x.id), late: [] }),
        workshopPoint: () => Promise.resolve(null),
      } as never,
    );
    const res = await TenantContext.run({ companyId: COMPANY, userId: DRIVER_A, role: UserRole.DRIVER }, () =>
      route.get({ userId: DRIVER_A, sub: DRIVER_A, companyId: COMPANY, role: UserRole.DRIVER } as never),
    );
    expect(res.order).toEqual([`pickup:${exact}`]);
    expect(res.loose.sort()).toEqual([`pickup:${approx}`, `pickup:${noPin}`].sort());
    expect(res.mode).toBe('delivery_first');
  });
});
