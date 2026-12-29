import { join } from 'path';
import { DataSource } from 'typeorm';
import { TenantContext } from '../../common/context/tenant.context';
import { OrderLifecycleStatus, UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { DriverTrip } from '../../entities/driver-trip.entity';
import { DriverTripPause } from '../../entities/driver-trip-pause.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import { Vehicle } from '../../entities/vehicle.entity';
import {
  brokenVehicleIds,
  leaveBrokenVehicle,
} from '../driver-tracking/vehicle-fault.query';
import { DriverTripService } from '../orders/driver-trip.service';
import { PICKUP_PAYEE_SQL, pickupPaidTo } from '../orders/pickup-payee';
import { BreakdownService } from './breakdown.service';

/**
 * «Mashina buzildi» — haqiqiy Postgres bilan: kim aytdi, kim oldi, haq kimga.
 * Xabar va ish haqi tayyorligi stub, holat yozuvlari haqiqiy.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_breakdown`,
};
const COMPANY = '11111111-1111-1111-1111-111111111111';
const CUSTOMER = '55555555-5555-5555-5555-555555555555';
const BEKZOD = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const DAVRON = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const OPERATOR = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const VEHICLE = '99999999-9999-9999-9999-999999999999';

let ds: DataSource;
let service: BreakdownService;
let told: { recipientId: string; type: string }[] = [];
let orderNumber = 100;

const as = (userId: string, role: UserRole): AuthUser =>
  ({ userId, role, companyId: COMPANY }) as AuthUser;
const bekzod = as(BEKZOD, UserRole.DRIVER);
const davron = as(DAVRON, UserRole.DRIVER);
const operator = as(OPERATOR, UserRole.OPERATOR);
const run = <T>(fn: () => Promise<T>) =>
  TenantContext.run(
    { companyId: COMPANY, userId: OPERATOR, role: 'operator' },
    fn,
  );

beforeAll(async () => {
  const admin = new DataSource({
    type: 'postgres',
    ...DB,
    database: 'postgres',
  });
  await admin.initialize();
  const exists = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [DB.database],
  );
  if (exists.length === 0)
    await admin.query(`CREATE DATABASE "${DB.database}"`);
  await admin.destroy();
  ds = new DataSource({
    type: 'postgres',
    ...DB,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  const tenant = new TenantService();
  service = new BreakdownService(
    ds,
    tenant,
    { assertAssignableDriver: () => Promise.resolve() } as never,
    { assertCanWork: () => Promise.resolve() } as never,
    { log: () => Promise.resolve() } as never,
    new DriverTripService(
      ds,
      tenant,
      ds.getRepository(DriverTrip),
      ds.getRepository(DriverTripPause),
    ),
    {
      required: () => Promise.resolve(false),
      assertOrderProof: () => Promise.resolve(null),
      consume: () => Promise.resolve(),
    } as never,
    {
      deliver: (_c: string, list: { recipientId: string; type: string }[]) => {
        told.push(
          ...list.map((n) => ({ recipientId: n.recipientId, type: n.type })),
        );
        return Promise.resolve();
      },
    } as never,
    {
      actorById: () =>
        Promise.resolve({ name: 'Davron', role: 'driver', phone: null }),
    } as never,
    { scanCompany: () => Promise.resolve(0) } as never,
  );
  await ds.getRepository(Company).save({ id: COMPANY, name: 'Test' } as never);
  await ds.getRepository(User).save(
    (
      [
        [BEKZOD, 'Bekzod', UserRole.DRIVER],
        [DAVRON, 'Davron', UserRole.DRIVER],
        [OPERATOR, 'Malika', UserRole.OPERATOR],
      ] as const
    ).map(
      ([id, fullName, role], i) =>
        ({
          id,
          companyId: COMPANY,
          fullName,
          phone: `+99890000020${i}`,
          passwordHash: 'x',
          role,
        }) as never,
    ),
  );
  await ds.getRepository(Customer).save({
    id: CUSTOMER,
    companyId: COMPANY,
    fullName: 'Mijoz',
    phoneNumber: '+998911111111',
  } as never);
  await ds
    .getRepository(Vehicle)
    .save({ id: VEHICLE, companyId: COMPANY, name: 'Damas 4' } as never);
});

afterAll(async () => {
  if (ds?.isInitialized) await ds.destroy();
});

beforeEach(async () => {
  told = [];
  for (const t of [
    'cargo_handoffs',
    'vehicle_faults',
    'vehicle_assignments',
    'driver_trip_pauses',
    'driver_trips',
    'orders',
  ]) {
    await ds.query(`DELETE FROM ${t}`);
  }
  await ds.query(
    `INSERT INTO vehicle_assignments (company_id, vehicle_id, driver_id, started_at) VALUES ($1, $2, $3, now())`,
    [COMPANY, VEHICLE, BEKZOD],
  );
});

async function order(over: Partial<Order>): Promise<string> {
  orderNumber += 1;
  const repo = ds.getRepository(Order);
  const saved = await repo.save(
    repo.create({
      companyId: COMPANY,
      orderNumber,
      customerId: CUSTOMER,
      subtotalAmount: '0.00',
      totalAmount: '100000.00',
      paidAmount: '0.00',
      ...over,
    } as never),
  );
  return (saved as unknown as Order).id;
}
const pickupInVan = () =>
  order({
    driverId: BEKZOD,
    status: OrderLifecycleStatus.IN_TRANSIT,
    pickupInVanAt: new Date(),
  });
const deliveryOnRoad = () =>
  order({
    deliveryDriverId: BEKZOD,
    status: OrderLifecycleStatus.OUT_FOR_DELIVERY,
    workshopReleasedAt: new Date(),
    deliveryEnRouteAt: new Date(),
  });
const get = (id: string) =>
  ds.getRepository(Order).findOneOrFail({ where: { id } });

/** Buzildi, ofis Davronni tanladi. */
async function brokenAndAssigned(): Promise<string> {
  const mine = await run(() => service.report(bekzod, { kind: 'stuck' }));
  await run(() => service.assignCargo(operator, mine.fault!.id, DAVRON));
  return mine.fault!.id;
}

describe('mashina buzildi', () => {
  it('«Oldim» gacha gilam eskisida; olingani o‘tadi, sig‘magani qoladi', async () => {
    const [p, d, stays] = [
      await pickupInVan(),
      await deliveryOnRoad(),
      await pickupInVan(),
    ];
    const id = await brokenAndAssigned();
    expect((await get(p)).driverId).toBe(BEKZOD);
    const incoming = (await run(() => service.mine(davron))).incoming;
    expect(incoming[0].orders).toHaveLength(3);

    await run(() => service.take(davron, id, [p, d]));
    expect(await get(p)).toMatchObject({
      driverId: DAVRON,
      pickupCollectorId: BEKZOD,
    });
    expect(await get(d)).toMatchObject({
      deliveryDriverId: DAVRON,
      status: OrderLifecycleStatus.READY_FOR_DELIVERY,
      deliveryEnRouteAt: null,
    });
    expect((await get(stays)).driverId).toBe(BEKZOD);
    expect((await run(() => service.mine(davron))).incoming).toEqual([]);
    expect((await run(() => service.mine(bekzod))).fault?.cargo).toHaveLength(
      1,
    );
    expect(told).toContainEqual({
      recipientId: BEKZOD,
      type: 'vehicle_rescue_done',
    });
  });

  it('olib kelish haqi gilamni mijozdan olganniki, ikkinchi marta o‘tsa ham', async () => {
    const p = await pickupInVan();
    const id = await brokenAndAssigned();
    await run(() => service.take(davron, id, [p]));
    const paid = (worker: string) =>
      ds
        .getRepository(Order)
        .count({ where: pickupPaidTo(worker, { companyId: COMPANY }) });
    expect([await paid(BEKZOD), await paid(DAVRON)]).toEqual([1, 0]);
    const rows = await ds
      .getRepository(Order)
      .createQueryBuilder('o')
      .select(PICKUP_PAYEE_SQL, 'who')
      .addSelect('COUNT(*)::int', 'n')
      .groupBy(PICKUP_PAYEE_SQL)
      .getRawMany();
    expect(rows).toEqual([{ who: BEKZOD, n: 1 }]);
  });

  it('ikki marta bosilsa ham bitta nosozlik; xavflisi «yura olmayman» ga o‘tadi', async () => {
    await run(() => service.report(bekzod, { kind: 'unsafe', note: 'Tormoz' }));
    await run(() => service.report(bekzod, { kind: 'stuck' }));
    await run(() => service.report(bekzod, { kind: 'stuck' }));
    const rows = await ds.query(`SELECT kind, note FROM vehicle_faults`);
    expect(rows).toEqual([{ kind: 'stuck', note: 'Tormoz' }]);
  });

  it('xavfli: javob bir marta beriladi va haydovchiga aytiladi', async () => {
    const id = (
      await run(() => service.report(bekzod, { kind: 'unsafe', note: 'Rul' }))
    ).fault!.id;
    await run(() => service.decide(operator, id, 'stop'));
    await expect(
      run(() => service.decide(operator, id, 'return')),
    ).rejects.toThrow('javob berilgan');
    expect((await run(() => service.mine(bekzod))).fault?.kind).toBe('stuck');
    expect(told).toEqual([
      { recipientId: BEKZOD, type: 'vehicle_unsafe_stop' },
    ]);
  });

  it('boshqa mashinaga o‘tsa ish o‘zida qoladi, hamkasbi bormaydi; mashina band', async () => {
    const p = await pickupInVan();
    await brokenAndAssigned();
    await ds.transaction((m) => leaveBrokenVehicle(m, COMPANY, BEKZOD, null));
    expect((await run(() => service.mine(bekzod))).fault).toBeNull();
    expect((await run(() => service.mine(davron))).incoming).toEqual([]);
    expect((await get(p)).driverId).toBe(BEKZOD);
    expect([...(await brokenVehicleIds(ds.manager, COMPANY))]).toEqual([
      VEHICLE,
    ]);
  });

  it('«Tuzaldi» — faqat yozgan haydovchi yoki huquqli odam; hamkasbiga aytiladi', async () => {
    await pickupInVan();
    const id = await brokenAndAssigned();
    await expect(run(() => service.fix(davron, id, false))).rejects.toThrow(
      'siz yozmagansiz',
    );
    told = [];
    await run(() => service.fix(bekzod, id, false));
    expect(told).toEqual([
      { recipientId: DAVRON, type: 'vehicle_rescue_cancelled' },
    ]);
    expect((await brokenVehicleIds(ds.manager, COMPANY)).size).toBe(0);
  });

  it('kichik nosozlik haydovchini to‘xtatmaydi va mashinani band qilmaydi', async () => {
    const mine = await run(() =>
      service.report(bekzod, { kind: 'minor', note: 'Chiroq' }),
    );
    expect(mine.fault).toBeNull();
    expect((await brokenVehicleIds(ds.manager, COMPANY)).size).toBe(0);
  });
});
