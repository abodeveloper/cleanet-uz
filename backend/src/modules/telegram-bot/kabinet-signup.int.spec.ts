import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import {
  CustomerBotRequestService,
  KABINET_SIGNUP_NOTE,
  isUnusedKabinetSignup,
} from './customer-bot-request.service';

/** Kabinetda raqam ulashish — haqiqiy baza: odam saqlanadi va keyin hamon «yangi». */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_kabinet_signup`,
};
const COMPANY = '78787878-7878-7878-7878-787878787878';
let ds: DataSource;
let service: CustomerBotRequestService;

beforeAll(async () => {
  const admin = new DataSource({ type: 'postgres', ...DB, database: 'postgres' });
  await admin.initialize();
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB.database]);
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
  await ds.getRepository(Company).save(ds.getRepository(Company).create({ id: COMPANY, name: 'Sinov' }));
  service = new CustomerBotRequestService(
    ds,
    ds.getRepository(CustomerOrderRequest),
    { deliver: jest.fn() } as never,
    { byRole: jest.fn().mockResolvedValue([]), byRoles: jest.fn().mockResolvedValue([]) } as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

describe('Kabinetda ro`yxatdan o`tish', () => {
  it('yangi raqam — odam saqlanadi va chatga ulanadi', async () => {
    const c = await service.registerFromKabinet({
      companyId: COMPANY,
      chatId: '5001',
      phone: '+998901112233',
      fullName: 'Aziza Karimova',
      telegramUsername: 'aziza',
    });
    expect(c).not.toBeNull();
    expect(c!.telegramChatId).toBe('5001');
    expect(c!.sourceNote).toBe(KABINET_SIGNUP_NOTE);
    expect(c!.nameUnknown).toBe(false);
    expect(await isUnusedKabinetSignup(ds.manager, c!)).toBe(true);
  });

  it('ismsiz Telegram — ismi noma`lum, raqam ism o`rnida', async () => {
    const c = await service.registerFromKabinet({
      companyId: COMPANY,
      chatId: '5002',
      phone: '+998901112244',
      fullName: null,
      telegramUsername: null,
    });
    expect(c!.nameUnknown).toBe(true);
    expect(c!.fullName).toBe('+998901112244');
  });

  it('bazada bor (botga ulanmagan) raqam — yangi odam ochilmaydi, o`sha ulanadi', async () => {
    const repo = ds.getRepository(Customer);
    const old = await repo.save(
      repo.create({ companyId: COMPANY, fullName: 'Dilshod', phoneNumber: '+998901112255' }),
    );
    const before = await repo.count({ where: { companyId: COMPANY } });
    const c = await service.registerFromKabinet({
      companyId: COMPANY,
      chatId: '5003',
      phone: '+998 90 111 22 55',
      fullName: 'Boshqa',
      telegramUsername: null,
    });
    expect(await repo.count({ where: { companyId: COMPANY } })).toBe(before);
    expect(c!.id).toBe(old.id);
    expect(c!.fullName).toBe('Dilshod');
    expect(c!.telegramChatId).toBe('5003');
    expect(await isUnusedKabinetSignup(ds.manager, c!)).toBe(false);
  });

  it('keyingi so`rov uni YANGI mijoz deb yozadi («Soxta» o`chira olsin)', async () => {
    const c = await ds.getRepository(Customer).findOneByOrFail({ companyId: COMPANY, telegramChatId: '5001' });
    const res = await service.submit({
      companyId: COMPANY,
      chatId: '5001',
      customerId: c.id,
      via: 'app',
      phone: c.phoneNumber,
      fullName: c.fullName,
      telegramUsername: null,
      fulfillmentMode: null,
      services: [],
      location: null,
      addressText: null,
      when: 'agree',
      comment: null,
    });
    expect(res.ok).toBe(true);
    const req = await ds.getRepository(CustomerOrderRequest).findOneByOrFail({ customerId: c.id });
    expect(req.newCustomer).toBe(true);
    // So'rovdan keyin — endi «ishlatilmagan ro'yxat» emas.
    expect(await isUnusedKabinetSignup(ds.manager, c)).toBe(false);
  });
});
