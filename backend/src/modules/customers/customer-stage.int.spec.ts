import { join } from 'path';
import { DataSource } from 'typeorm';
import { OrderLifecycleStatus } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerLocationUpdate } from '../../entities/customer-location-update.entity';
import { Order } from '../../entities/order.entity';
import { CustomersService } from './customers.service';

/**
 * Odam bosqichi (Qiziqqan / Mijoz / Doimiy / Yo'qotilgan) — haqiqiy baza
 * ustida: chip sonlari ro'yxat bilan mos, bosqichlar kesishmaydi va har
 * qatorning belgisi o'z chipiga to'g'ri keladi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_customer_stage`,
};
const COMPANY = '44444444-4444-4444-4444-444444444444';
const DAY = 24 * 60 * 60_000;

let ds: DataSource;
let service: CustomersService;
let orderNo = 0;

async function ensureTestDatabase(): Promise<void> {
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
}

async function person(name: string, phone: string) {
  return ds.getRepository(Customer).save(
    ds.getRepository(Customer).create({
      companyId: COMPANY,
      fullName: name,
      phoneNumber: phone,
    }),
  );
}

async function order(
  customerId: string,
  daysAgo: number,
  status: OrderLifecycleStatus,
) {
  orderNo += 1;
  return ds.getRepository(Order).save(
    ds.getRepository(Order).create({
      companyId: COMPANY,
      orderNumber: orderNo,
      customerId,
      status,
      createdAt: new Date(Date.now() - daysAgo * DAY),
    }),
  );
}

beforeAll(async () => {
  await ensureTestDatabase();
  ds = new DataSource({
    type: 'postgres',
    ...DB,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  await ds
    .getRepository(Company)
    .save(ds.getRepository(Company).create({ id: COMPANY, name: 'Sinov' }));

  const done = OrderLifecycleStatus.COMPLETED;
  await person('Qiziqqan', '+998900000001');
  const cancelledOnly = await person('Bekor qilgan', '+998900000002');
  await order(cancelledOnly.id, 5, OrderLifecycleStatus.CANCELLED);
  const one = await person('Bir martalik', '+998900000003');
  await order(one.id, 10, done);
  const regular = await person('Doimiy', '+998900000004');
  for (const d of [90, 60, 30, 5]) await order(regular.id, d, done);
  const lapsed = await person("Yo'qotilgan", '+998900000005');
  for (const d of [400, 340, 280, 220]) await order(lapsed.id, d, done);

  service = new CustomersService(
    ds.getRepository(Customer),
    ds.getRepository(Order),
    ds.getRepository(CustomerLocationUpdate),
    { requireCompanyId: () => COMPANY } as never,
    {} as never,
    {} as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

describe('odam bosqichi', () => {
  it('chip sonlari: har bosqich to‘g‘ri, yig‘indi «Hammasi» ga teng', async () => {
    const counts = await service.stageCounts({});
    expect(counts).toEqual({
      all: 5,
      lead: 2,
      customer: 1,
      regular: 1,
      lapsed: 1,
    });
    expect(counts.lead + counts.customer + counts.regular + counts.lapsed).toBe(
      counts.all,
    );
  });

  it.each([
    ['lead', ['Bekor qilgan', 'Qiziqqan']],
    ['customer', ['Bir martalik']],
    ['regular', ['Doimiy']],
    ['lapsed', ["Yo'qotilgan"]],
  ] as const)(
    '%s filtri — o‘sha odamlar va belgisi o‘sha bosqich',
    async (stage, names) => {
      const res = await service.findAll({ stage, limit: 50 });
      const rows = res.data as Array<{ fullName: string; stage: string }>;
      expect(rows.map((r) => r.fullName).sort()).toEqual([...names].sort());
      expect(rows.every((r) => r.stage === stage)).toBe(true);
    },
  );
});

describe('telefon tekshiruvi', () => {
  it('tugallanmagan buyurtmalar aytiladi; yopilgani va mijozga qaytgani — yo‘q', async () => {
    const phoneNumber = '+998900000009';
    const c = await person('Qayta qo‘ng‘iroq', phoneNumber);
    const ask = async () => {
      const res = await service.checkPhoneAvailability(phoneNumber);
      return res.available ? null : res.openOrders.map((o) => o.orderNumber);
    };
    await order(c.id, 9, OrderLifecycleStatus.COMPLETED);
    const back = await order(c.id, 8, OrderLifecycleStatus.OUT_FOR_DELIVERY);
    await ds
      .getRepository(Order)
      .update({ id: back.id }, { deliveredAt: new Date() });
    expect(await ask()).toEqual([]);

    const old = await order(c.id, 3, OrderLifecycleStatus.WASHING);
    const fresh = await order(c.id, 1, OrderLifecycleStatus.PENDING);
    expect(await ask()).toEqual([fresh.orderNumber, old.orderNumber]);
  });
});
