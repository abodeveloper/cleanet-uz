import { join } from 'path';
import { DataSource } from 'typeorm';
import { OrderFulfillmentMode } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { ReportsService } from './reports.service';

/**
 * Hisobot «Xodimlar → Ish turi bo'yicha» — haqiqiy baza: qator ish
 * yozuvining turidan quriladi (lavozimdan emas), qo'shimcha ish nomi bilan,
 * m² ulush bilan, qaytgan alohida, rejim filtri ishlaydi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_workforce_jobs`,
};
const COMPANY = '77777777-7777-7777-7777-777777777777';
const IRON = '11111111-2222-3333-4444-555555555555';
let ds: DataSource;
let service: ReportsService;
let cashierId: string;
let washerId: string;

type JobRow = {
  workerId: string;
  workerName: string;
  avatarUrl: string | null;
  job: string;
  workId: string | null;
  workName: string | null;
  itemsCounted: number;
  itemsReturned: number;
  measureSqm: string;
  activeDays: number;
  perDay: string | null;
  rewashRate: string | null;
};

const jobRows = (mode?: OrderFulfillmentMode): Promise<JobRow[]> =>
  (
    service as unknown as {
      workforceJobRows: (
        c: string,
        b: { from: Date; to: Date },
        m?: OrderFulfillmentMode,
      ) => Promise<JobRow[]>;
    }
  ).workforceJobRows(
    COMPANY,
    { from: new Date(Date.now() - 7 * 86400_000), to: new Date() },
    mode,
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
  await ds
    .getRepository(Company)
    .save(ds.getRepository(Company).create({ id: COMPANY, name: 'Sinov' }));

  const [cashier] = await ds.query(
    `INSERT INTO users (company_id, full_name, phone, password_hash, role, avatar_url)
     VALUES ($1, 'Kassir Malika', '+998900000101', 'x', 'cashier', 'avatars/malika.jpg') RETURNING id`,
    [COMPANY],
  );
  const [washer] = await ds.query(
    `INSERT INTO users (company_id, full_name, phone, password_hash, role)
     VALUES ($1, 'Yuvuvchi Sardor', '+998900000102', 'x', 'washer') RETURNING id`,
    [COMPANY],
  );
  cashierId = cashier.id;
  washerId = washer.id;
  const [customer] = await ds.query(
    `INSERT INTO customers (company_id, full_name, phone_number)
     VALUES ($1, 'Mijoz', '+998900000199') RETURNING id`,
    [COMPANY],
  );
  const [carpet] = await ds.query(
    `INSERT INTO services (company_id, name, unit_type, price_per_unit)
     VALUES ($1, 'Gilam', 'sq_meter', 10000) RETURNING id`,
    [COMPANY],
  );
  const order = async (n: number, mode: string) =>
    (
      await ds.query(
        `INSERT INTO orders (company_id, customer_id, order_number, total_amount, fulfillment_mode)
         VALUES ($1, $2, $3, 0, $4) RETURNING id`,
        [COMPANY, customer.id, n, mode],
      )
    )[0].id as string;
  let seq = 0;
  const item = async (orderId: string, area: number) =>
    (
      await ds.query(
        `INSERT INTO order_items (company_id, order_id, service_id, quantity, area, short_id)
         VALUES ($1, $2, $3, 1, $4, $5) RETURNING id`,
        [COMPANY, orderId, carpet.id, area, `S${++seq}`],
      )
    )[0].id as string;

  const workshop = await order(1, 'workshop');
  const onSite = await order(2, 'on_site');
  const a = await item(workshop, 10);
  const b = await item(workshop, 6);
  const c = await item(onSite, 4);

  const logs = ds.getRepository(OrderItemWorkLog);
  const now = new Date();
  const log = (p: Partial<OrderItemWorkLog>) =>
    logs.save(
      logs.create({
        companyId: COMPANY,
        completedAt: now,
        status: 'counted' as OrderItemWorkLog['status'],
        share: 1,
        ...p,
      } as Partial<OrderItemWorkLog>),
    );
  // Kassir (lavozimi — kassir) kichik tsexda: yuvdi (sherik bilan, ulush
  // 0.5), qadoqladi va dazmolladi.
  await log({
    orderItemId: a,
    orderId: workshop,
    workerId: cashierId,
    role: 'washer' as never,
    share: 0.5,
  });
  await log({
    orderItemId: a,
    orderId: workshop,
    workerId: washerId,
    role: 'washer' as never,
    share: 0.5,
  });
  await log({
    orderItemId: b,
    orderId: workshop,
    workerId: cashierId,
    role: 'packager' as never,
  });
  await log({
    orderItemId: b,
    orderId: workshop,
    workerId: cashierId,
    role: 'extra' as never,
    workId: IRON,
    workName: 'Dazmol',
  });
  // Yuvuvchining qaytgan ishi va joyida yuvish.
  await log({
    orderItemId: b,
    orderId: workshop,
    workerId: washerId,
    role: 'washer' as never,
    status: 'returned' as OrderItemWorkLog['status'],
    returnedAt: now,
  });
  await log({
    orderItemId: c,
    orderId: onSite,
    workerId: washerId,
    role: 'on_site_washer' as never,
  });

  service = Object.assign(Object.create(ReportsService.prototype), {
    workLogRepo: logs,
  }) as ReportsService;
});

afterAll(async () => {
  await ds?.destroy();
});

it('qator — ish yozuvining turi bo‘yicha, lavozim emas; qo‘shimcha ish nomi bilan', async () => {
  const rows = await jobRows();
  const mine = rows.filter((r) => r.workerId === cashierId);
  expect(mine.map((r) => r.job).sort()).toEqual([
    'extra',
    'packager',
    'washer',
  ]);
  const wash = mine.find((r) => r.job === 'washer')!;
  // Ishtirok — butun buyum; m² — ulushi (10 × 0.5).
  expect(wash.itemsCounted).toBe(1);
  expect(Number(wash.measureSqm)).toBe(5);
  expect(wash.activeDays).toBe(1);
  expect(wash.rewashRate).toBe('0.0');
  const iron = mine.find((r) => r.job === 'extra')!;
  expect(iron).toMatchObject({
    workId: IRON,
    workName: 'Dazmol',
    itemsCounted: 1,
  });
  // Yuvish/qadoqlashda ish nomi bo'lmaydi.
  expect(wash.workId).toBeNull();
  // Jadvalda doirachada xodim rasmi chiqadi, faqat harf emas.
  expect(mine.every((r) => r.avatarUrl === 'avatars/malika.jpg')).toBe(true);
  expect(rows.find((r) => r.workerId === washerId)?.avatarUrl).toBeNull();
});

it('qaytgan ish alohida sanaladi, yig‘indi xodimning jami ishiga teng', async () => {
  const rows = await jobRows();
  const washer = rows.filter((r) => r.workerId === washerId);
  const wash = washer.find((r) => r.job === 'washer')!;
  expect(wash.itemsCounted).toBe(1);
  expect(wash.itemsReturned).toBe(1);
  expect(wash.rewashRate).toBe('50.0');
  // Barcha ish turlari yig'indisi = shu davrdagi yozuvlar soni (getWorkforce
  // `itemsCounted` / `itemsReturned` shu qoidada sanaydi).
  const [{ counted, returned }] = await ds.query(
    `SELECT COUNT(*) FILTER (WHERE status = 'counted')::int AS counted,
            COUNT(*) FILTER (WHERE status = 'returned')::int AS returned
       FROM order_item_work_logs WHERE worker_id = $1`,
    [washerId],
  );
  expect(washer.reduce((s, r) => s + r.itemsCounted, 0)).toBe(counted);
  expect(washer.reduce((s, r) => s + r.itemsReturned, 0)).toBe(returned);
});

it('«Olib ketib yuvish» filtri joyida yuvishni chiqarmaydi', async () => {
  const rows = await jobRows(OrderFulfillmentMode.WORKSHOP);
  expect(rows.some((r) => r.job === 'on_site_washer')).toBe(false);
  const onSite = await jobRows(OrderFulfillmentMode.ON_SITE);
  expect(onSite.map((r) => r.job)).toEqual(['on_site_washer']);
});
