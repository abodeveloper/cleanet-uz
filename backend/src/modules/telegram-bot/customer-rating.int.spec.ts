import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { CustomerRatingService } from './customer-rating.service';

/** Past baho sababi — haqiqiy baza: faqat past bahoga, bir marta, hodisada. */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_rating`,
};
const COMPANY = '77777777-7777-7777-7777-777777777777';
let ds: DataSource;
let service: CustomerRatingService;
const log = jest.fn();
let customerId: string;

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
  if (!exists.length) await admin.query(`CREATE DATABASE "${DB.database}"`);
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
  customerId = (
    await ds
      .getRepository(Customer)
      .save(
        ds
          .getRepository(Customer)
          .create({
            companyId: COMPANY,
            fullName: 'Ali',
            phoneNumber: '+998900000001',
          }),
      )
  ).id;
  service = new CustomerRatingService(ds.getRepository(Order), {
    log,
  } as never);
});

afterAll(async () => {
  await ds?.destroy();
});

const order = async (n: number) =>
  (
    await ds.getRepository(Order).save(
      ds.getRepository(Order).create({
        companyId: COMPANY,
        customerId,
        orderNumber: n,
        status: 'completed',
        totalAmount: '100000.00',
      } as Partial<Order>),
    )
  ).id;

it('past baho: sabab bir marta saqlanadi va hodisaga tushadi', async () => {
  const id = await order(1);
  expect(await service.rate(customerId, id, 2)).toBe('ask_comment');
  expect(await service.setReason(customerId, id, 'late')).toBe(true);
  expect(await service.setReason(customerId, id, 'stain')).toBe(false);
  await service.comment(customerId, id, null);
  expect(log).toHaveBeenCalledTimes(1);
  expect(log.mock.calls[0][0].metadata).toEqual({ rating: 2, reason: 'late' });
  const row = await ds.getRepository(Order).findOneByOrFail({ id });
  expect(row.customerRatingReason).toBe('late');
});

it('yuqori bahoga sabab yozilmaydi', async () => {
  const id = await order(2);
  expect(await service.rate(customerId, id, 5)).toBe('thanks');
  expect(await service.setReason(customerId, id, 'late')).toBe(false);
});
