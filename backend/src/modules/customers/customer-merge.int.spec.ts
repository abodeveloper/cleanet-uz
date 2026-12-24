import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { CustomerLocationUpdate } from '../../entities/customer-location-update.entity';
import { Order } from '../../entities/order.entity';
import { CUSTOMER_REF_TABLES, CustomersService } from './customers.service';

/**
 * Mijoz kartalarini birlashtirish (2026-11-20, 3-bosqich) — haqiqiy baza:
 * buyurtma, murojaat va boshqa izlar ko'chadi, bo'sh maydonlar to'ladi,
 * ortiqcha karta o'chadi; `CUSTOMER_REF_TABLES` bazadagi hamma
 * `customer_id` ustuni bilan bir xil.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_customer_merge`,
};
const COMPANY = '44444444-4444-4444-4444-444444444444';

let ds: DataSource;
let service: CustomersService;
const syncDebt = jest.fn();
const record = jest.fn();

async function ensureTestDatabase(): Promise<void> {
  const admin = new DataSource({ type: 'postgres', ...DB, database: 'postgres' });
  await admin.initialize();
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB.database]);
  if (exists.length === 0) await admin.query(`CREATE DATABASE "${DB.database}"`);
  await admin.destroy();
}

const person = (fields: Partial<Customer>) =>
  ds.getRepository(Customer).save(
    ds.getRepository(Customer).create({ companyId: COMPANY, ...fields }),
  );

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
  await ds.getRepository(Company).save(
    ds.getRepository(Company).create({ id: COMPANY, name: 'Sinov' }),
  );
  service = new CustomersService(
    ds.getRepository(Customer),
    ds.getRepository(Order),
    ds.getRepository(CustomerLocationUpdate),
    { requireCompanyId: () => COMPANY } as never,
    { record } as never,
    { syncCustomerDebt: syncDebt } as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

it('ro‘yxat bazadagi hamma customer_id ustuni bilan bir xil', async () => {
  const rows: { table_name: string }[] = await ds.query(
    `SELECT table_name FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name = 'customer_id'`,
  );
  expect(rows.map((r) => r.table_name).sort()).toEqual([...CUSTOMER_REF_TABLES].sort());
});

it('takror karta: ikkinchi raqam boshqa kartaning asosiy raqami', async () => {
  const a = await person({ fullName: 'Ali', phoneNumber: '+998901110001', phoneNumber2: '+998901110002' });
  const b = await person({ fullName: '+998901110002', phoneNumber: '+998901110002', nameUnknown: true });
  const dups = await service.duplicates(a.id);
  expect(dups.map((d) => d.id)).toEqual([b.id]);
  expect(dups[0]).toMatchObject({ fullName: null, reason: 'phone' });
});

it('birlashtirish: izlar ko‘chadi, bo‘sh maydon to‘ladi, ortiqcha karta o‘chadi', async () => {
  const target = await person({ fullName: 'Vali', phoneNumber: '+998902220001' });
  const source = await person({
    fullName: 'Vali aka',
    phoneNumber: '+998902220002',
    address: 'Chilonzor 5',
    telegramChatId: 'chat-777',
    debtDueAt: '2026-12-01' as never,
  });
  const order = await ds.getRepository(Order).save(
    ds.getRepository(Order).create({ companyId: COMPANY, orderNumber: 1, customerId: source.id }),
  );
  await ds.getRepository(CustomerOrderRequest).save(
    ds.getRepository(CustomerOrderRequest).create({
      companyId: COMPANY,
      customerId: source.id,
      source: 'telegram',
      status: 'pending',
    }),
  );
  await service.merge(target.id, source.id, 'boss');
  expect(await ds.getRepository(Customer).findOneBy({ id: source.id })).toBeNull();
  const t = await ds.getRepository(Customer).findOneByOrFail({ id: target.id });
  expect(t.phoneNumber2).toBe('+998902220002');
  expect(t.address).toBe('Chilonzor 5');
  expect(t.telegramChatId).toBe('chat-777');
  expect(t.debtDueAt).not.toBeNull();
  expect((await ds.getRepository(Order).findOneByOrFail({ id: order.id })).customerId).toBe(target.id);
  expect(await ds.getRepository(CustomerOrderRequest).countBy({ customerId: target.id })).toBe(1);
  expect(syncDebt).toHaveBeenCalledWith(target.id);
  expect(record).toHaveBeenCalledWith(expect.objectContaining({ note: 'merge' }));
});

it('birlashtirish: do‘st mukofoti va havola kodi yangi kartaga o‘tadi', async () => {
  const target = await person({ fullName: 'Karim', phoneNumber: '+998904440001' });
  const source = await person({
    fullName: 'Karim aka',
    phoneNumber: '+998904440002',
    referralCode: 'KARIM2',
  });
  const friend = await person({ fullName: 'Do‘st', phoneNumber: '+998904440003' });
  const add = (chat: string, friendId: string, status: string) =>
    ds.query(
      `INSERT INTO referrals (company_id, referrer_id, friend_chat_id, friend_customer_id, status)
       VALUES ($1, $2, $3, $4, $5)`,
      [COMPANY, source.id, chat, friendId, status],
    );
  await add('m-1', friend.id, 'rewarded');
  // Ikkala karta bir odam ekan — o'zini o'zi taklif qilgani o'chadi.
  await add('m-2', target.id, 'visited');
  await service.merge(target.id, source.id, 'boss');
  const rows = await ds.query(`SELECT referrer_id, friend_chat_id FROM referrals`);
  expect(rows).toEqual([{ referrer_id: target.id, friend_chat_id: 'm-1' }]);
  const t = await ds.getRepository(Customer).findOneByOrFail({ id: target.id });
  expect(t.referralCode).toBe('KARIM2');
});

it('ikki xil Telegram — rad, hech narsa o‘zgarmaydi', async () => {
  const a = await person({ fullName: 'A', phoneNumber: '+998903330001', telegramChatId: 'c-1' });
  const b = await person({ fullName: 'B', phoneNumber: '+998903330002', telegramChatId: 'c-2' });
  await expect(service.merge(a.id, b.id, 'boss')).rejects.toThrow('Telegram');
  expect(await ds.getRepository(Customer).findOneBy({ id: b.id })).not.toBeNull();
});
