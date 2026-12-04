import { join } from 'path';
import { DataSource } from 'typeorm';
import { CompaniesService } from './companies.service';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { Service } from '../../entities/service.entity';
import { MoneyPlace } from '../../entities/money-place.entity';
import { MoneyTransfer } from '../../entities/money-transfer.entity';
import { DomainAuditLog } from '../../entities/domain-audit-log.entity';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import {
  MoneyPlaceKind,
  OrderLifecycleStatus,
  ServiceUnitType,
  UserRole,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';

/**
 * Korxonani MA'LUMOTLARI BILAN o'chirish — haqiqiy bog'lanishlar ustida.
 *
 * Birlik testi (`company-lifecycle.spec.ts`) bazani mock qiladi va shuning
 * uchun `RESTRICT` bog'lanishlarni ko'rmaydi: aynan shu sababdan tasodifiy
 * tartibdagi o'chirish yillab sezilmay turgan.
 *
 * Postgres ishlab turishi kerak (docker-compose); alohida test bazasi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_company_purge`,
};

const PLATFORM = '00000000-0000-0000-0000-000000000001';
const GONE = '11111111-1111-1111-1111-111111111111';
const KEPT = '22222222-2222-2222-2222-222222222222';

const ACTOR: AuthUser = {
  sub: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  userId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  role: UserRole.SUPER_ADMIN,
  companyId: PLATFORM,
  fullName: 'Super Admin',
};

let ds: DataSource;
let service: CompaniesService;

async function ensureTestDatabase(): Promise<void> {
  const admin = new DataSource({
    type: 'postgres',
    host: DB.host,
    port: DB.port,
    username: DB.username,
    password: DB.password,
    database: 'postgres',
  });
  await admin.initialize();
  const exists = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [DB.database],
  );
  if (exists.length === 0) {
    await admin.query(`CREATE DATABASE "${DB.database}"`);
  }
  await admin.destroy();
}

/** Bog'lanishlari bor to'liq korxona: mijoz → buyurtma → buyum → xizmat, kassa → o'tkazma. */
async function seedCompany(
  id: string,
  phoneTail: string,
  archivedDaysAgo?: number,
) {
  const repo = <T extends object>(e: new () => T) => ds.getRepository(e);
  await repo(Company).save(
    repo(Company).create({
      id,
      name: `Korxona ${phoneTail}`,
      isActive: archivedDaysAgo === undefined,
      archivedAt:
        archivedDaysAgo === undefined
          ? null
          : new Date(Date.now() - archivedDaysAgo * 24 * 60 * 60 * 1000),
    }),
  );
  await repo(User).save(
    repo(User).create({
      companyId: id,
      fullName: 'Rahbar',
      phone: `+99890000${phoneTail}`,
      passwordHash: 'x',
      role: UserRole.COMPANY_ADMIN,
    }),
  );
  const customer = await repo(Customer).save(
    repo(Customer).create({
      companyId: id,
      fullName: 'Mijoz',
      phoneNumber: `+99891111${phoneTail}`,
    }),
  );
  const svc = await repo(Service).save(
    repo(Service).create({
      companyId: id,
      name: 'Gilam',
      pricePerUnit: '10000.00',
      unitType: ServiceUnitType.SQ_METER,
    }),
  );
  const order = await repo(Order).save(
    repo(Order).create({
      companyId: id,
      orderNumber: 1,
      customerId: customer.id,
      status: OrderLifecycleStatus.COMPLETED,
      totalAmount: '100000.00',
      paidAmount: '0.00',
    }),
  );
  await repo(OrderItem).save(
    repo(OrderItem).create({
      companyId: id,
      orderId: order.id,
      serviceId: svc.id,
      shortId: 'A-1',
    }),
  );
  const [from, to] = await repo(MoneyPlace).save([
    repo(MoneyPlace).create({
      companyId: id,
      kind: MoneyPlaceKind.CASH_DRAWER,
      name: 'Asosiy kassa',
    }),
    repo(MoneyPlace).create({
      companyId: id,
      kind: MoneyPlaceKind.CASH_DRAWER,
      name: 'Ikkinchi stol',
    }),
  ]);
  await repo(MoneyTransfer).save(
    repo(MoneyTransfer).create({
      companyId: id,
      fromPlaceId: from.id,
      toPlaceId: to.id,
      amount: '5000.00',
    }),
  );
}

const countRows = async (table: string, companyId: string) =>
  (
    await ds.query(
      `SELECT COUNT(*)::int AS c FROM "${table}" WHERE company_id = $1`,
      [companyId],
    )
  )[0].c as number;

beforeAll(async () => {
  await ensureTestDatabase();
  ds = new DataSource({
    type: 'postgres',
    host: DB.host,
    port: DB.port,
    username: DB.username,
    password: DB.password,
    database: DB.database,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();

  const domainAudit = new DomainAuditService(ds.getRepository(DomainAuditLog), {
    requireCompanyId: () => PLATFORM,
  } as never);
  service = new CompaniesService(
    ds.getRepository(Company),
    ds.getRepository(User),
    ds,
    {} as never,
    {} as never,
    {} as never,
    domainAudit,
    {
      invalidate: jest.fn(),
      getRetention: jest
        .fn()
        .mockResolvedValue({ autoArchiveDays: 90, purgeAfterDays: 365 }),
    } as never,
    { isPlatform: jest.fn().mockResolvedValue(false) } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { get: () => undefined } as never,
    { has: async () => true, withPlan: async (_c: string, s: unknown) => s, assert: async () => undefined, limits: async () => ({ aiMonthlyUsd: null, smsMonthlyLimit: null }) } as never,
  );

  await ds
    .getRepository(Company)
    .save(
      ds.getRepository(Company).create({ id: PLATFORM, name: 'Platforma' }),
    );
  await ds.getRepository(User).save(
    ds.getRepository(User).create({
      id: ACTOR.userId,
      companyId: PLATFORM,
      fullName: 'Super Admin',
      phone: '+998900000000',
      passwordHash: 'x',
      role: UserRole.SUPER_ADMIN,
    }),
  );
  await seedCompany(GONE, '0001', 400);
  await seedCompany(KEPT, '0002');
}, 60000);

afterAll(async () => {
  if (ds?.isInitialized) await ds.destroy();
});

describe("ma'lumotli korxonani o'chirish (haqiqiy baza)", () => {
  it('buyurtmasiz, lekin kassa o’tkazmasi bor korxona «bo’sh» emas', async () => {
    const usage = await service.getUsage(KEPT);

    expect(usage.otherRecords).toBeGreaterThan(0);
    expect(usage.hasBusinessData).toBe(true);
  });

  it('nom tasdiqlanmasa o’chmaydi va jurnalda «o’chirildi» qolmaydi', async () => {
    await expect(service.remove(GONE, ACTOR, 'boshqa nom')).rejects.toThrow();

    expect(await countRows('orders', GONE)).toBe(1);
    expect(
      await ds
        .getRepository(DomainAuditLog)
        .count({ where: { entityId: GONE } }),
    ).toBe(0);
  });

  it('bog’lanishlari bor korxona to’liq o’chadi, qo’shnisi tegilmaydi', async () => {
    const result = await service.remove(GONE, ACTOR, 'Korxona 0001');

    expect(result.deleted).toBe(true);
    for (const table of [
      'orders',
      'order_items',
      'customers',
      'services',
      'money_transfers',
      'money_places',
      'users',
    ]) {
      expect([table, await countRows(table, GONE)]).toEqual([table, 0]);
      expect([table, await countRows(table, KEPT)]).not.toEqual([table, 0]);
    }
    expect(await ds.getRepository(Company).count({ where: { id: GONE } })).toBe(
      0,
    );

    // Iz platforma korxonasida qoladi — o'chirilgan korxona bilan birga ketmaydi.
    const trace = await ds
      .getRepository(DomainAuditLog)
      .findOne({ where: { entityId: GONE } });
    expect(trace?.note).toBe('delete');
    expect(trace?.companyId).toBe(PLATFORM);
  });
});
