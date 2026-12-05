import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { SmsBalanceEntry } from '../../entities/sms-balance-entry.entity';
import { SmsMessage } from '../../entities/sms-message.entity';
import { User } from '../../entities/user.entity';
import { SmsAlertsService } from './sms-alerts.service';

/**
 * Tannarx rejimi ogohlantirishlari haqiqiy bazada: kam/tugagan balans rahbarga
 * kuniga bir marta; Eskiz yetishmasa super adminga; narx tekshiruvi telefon va
 * matnni qaytarmaydi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_sms_alerts`,
};
const COMPANY = '77777777-7777-7777-7777-777777777770';
const PLATFORM = '77777777-7777-7777-7777-777777777771';
const ADMIN = '77777777-7777-7777-7777-777777777772';
const SUPER = '77777777-7777-7777-7777-777777777773';
let ds: DataSource;
let service: SmsAlertsService;
let eskizBalance: number | null = 1_000_000;
let statusRaw: unknown = null;
const delivered: {
  companyId: string;
  type: string;
  title: string;
  to: string;
}[] = [];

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
  const companies = ds.getRepository(Company);
  await companies.save([
    companies.create({
      id: COMPANY,
      name: 'Sinov',
      smsBilling: 'at_cost',
      customerSmsEnabled: true,
    }),
    companies.create({ id: PLATFORM, name: 'Cleanet' }),
  ]);
  const users = ds.getRepository(User);
  await users.save([
    users.create({
      id: ADMIN,
      companyId: COMPANY,
      role: UserRole.COMPANY_ADMIN,
      fullName: 'Rahbar',
      phone: '+998900000001',
      passwordHash: 'x',
    } as Partial<User>),
    users.create({
      id: SUPER,
      companyId: PLATFORM,
      role: UserRole.SUPER_ADMIN,
      fullName: 'Super',
      phone: '+998900000002',
      passwordHash: 'x',
    } as Partial<User>),
  ]);
  service = new SmsAlertsService(
    ds,
    ds.getRepository(NotificationReminder),
    users,
    {
      deliver: async (
        companyId: string,
        inApp: { recipientId: string; type: string; title: string }[],
      ) => {
        for (const n of inApp)
          delivered.push({
            companyId,
            type: n.type,
            title: n.title,
            to: n.recipientId,
          });
      },
    } as never,
    {
      byRole: async (companyId: string, role: UserRole) =>
        (await users.find({ where: { companyId, role } })).map((u) => u.id),
    } as never,
    {
      getSmsBalanceConfig: async () => ({
        serviceReserve: 300_000,
        servicePartPrice: 170,
      }),
    } as never,
    {
      getLimit: async () => eskizBalance,
      statusById: async () => statusRaw,
    } as never,
    {
      policy: async () => ({ off: null, billing: 'included', limit: quota }),
    } as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

beforeEach(async () => {
  delivered.length = 0;
  await ds.getRepository(NotificationReminder).clear();
  await ds.getRepository(SmsBalanceEntry).clear();
  await ds.getRepository(SmsMessage).clear();
});

let quota = 10;

const credit = (amount: number) =>
  ds.getRepository(SmsBalanceEntry).insert({
    companyId: COMPANY,
    kind: 'topup',
    amount: amount.toFixed(2),
    ref: `t${amount}`,
  });

it('balans kam — rahbarga bitta «kam» xabari, qayta tekshiruvda yana yo‘q', async () => {
  await credit(15_000);
  expect(await service.checkCompanies()).toBe(1);
  expect(delivered).toEqual([
    expect.objectContaining({
      companyId: COMPANY,
      type: 'sms_balance_low',
      to: ADMIN,
    }),
  ]);
  expect(await service.checkCompanies()).toBe(0);
});

it('bugun balans yetmay ketmagan SMS — «tugadi»; balans yetarli bo‘lsa — xabar yo‘q', async () => {
  await credit(100_000);
  expect(await service.checkCompanies()).toBe(0);
  await ds.getRepository(SmsMessage).insert({
    companyId: COMPANY,
    kind: 'ready',
    phoneTail: '1234',
    status: 'no_balance',
  });
  expect(await service.checkCompanies()).toBe(1);
  expect(delivered[0]).toMatchObject({ type: 'sms_balance_empty' });
});

it('Eskiz korxonalar puli + zaxiradan kam — super adminga bitta xabar', async () => {
  await credit(250_000);
  eskizBalance = 500_000;
  expect(await service.eskizHealth()).toMatchObject({
    prepaidTotal: 250_000,
    shortfall: 50_000,
    prepaidCompanies: 1,
  });
  expect(await service.checkEskiz()).toBe(true);
  expect(delivered).toEqual([
    expect.objectContaining({
      companyId: PLATFORM,
      type: 'eskiz_balance_low',
      to: SUPER,
    }),
  ]);
  expect(await service.checkEskiz()).toBe(false);
  eskizBalance = 600_000;
  await ds.getRepository(NotificationReminder).clear();
  expect(await service.checkEskiz()).toBe(false);
});

it('narx tekshiruvi: oxirgi SMS, faqat narx maydonlari (telefon va matn yo‘q)', async () => {
  expect(await service.priceCheck()).toEqual({ found: false });
  await ds.getRepository(SmsMessage).insert({
    companyId: COMPANY,
    kind: 'ready',
    phoneTail: '1234',
    status: 'sent',
    providerId: 'uuid-1',
  });
  statusRaw = {
    data: {
      status: 'DELIVERED',
      price: 115,
      total_price: 230,
      parts_count: 2,
      to: '998901112233',
      message: 'maxfiy',
    },
  };
  const r = await service.priceCheck();
  expect(r).toMatchObject({
    found: true,
    answered: true,
    status: 'DELIVERED',
    totalPrice: 230,
    recognized: 230,
  });
  expect(JSON.stringify(r)).not.toContain('998901112233');
  expect(JSON.stringify(r)).not.toContain('maxfiy');
});

it('tekin qismi tugab balansdan ketayotgan `included` korxona ham ogohlantiriladi', async () => {
  await ds
    .getRepository(Company)
    .update({ id: COMPANY }, { smsBilling: 'included' });
  await credit(5_000);
  // Shu oy balansdan SMS ketmagan — tekin qism hali bor: xabar yo'q.
  expect(await service.checkCompanies()).toBe(0);
  await ds.getRepository(SmsMessage).insert({
    companyId: COMPANY,
    kind: 'ready',
    phoneTail: '1234',
    status: 'sent',
    billed: 'balance',
  });
  expect(await service.checkCompanies()).toBe(1);
  expect(delivered[0]).toMatchObject({ type: 'sms_balance_low' });
});

it('tekin SMS: 80 % da va tugaganda rahbarga oyiga bittadan', async () => {
  await ds
    .getRepository(Company)
    .update({ id: COMPANY }, { smsBilling: 'included' });
  quota = 10;
  const sms = (n: number) =>
    ds.getRepository(SmsMessage).insert(
      Array.from({ length: n }, () => ({
        companyId: COMPANY,
        kind: 'ready',
        phoneTail: '1234',
        status: 'sent' as const,
      })),
    );
  await sms(7);
  expect(await service.checkQuota()).toBe(0);
  await sms(1);
  expect(await service.checkQuota()).toBe(1);
  expect(delivered.at(-1)).toMatchObject({ type: 'sms_quota_near', to: ADMIN });
  expect(await service.checkQuota()).toBe(0); // shu oy takror yo'q
  await sms(2);
  expect(await service.checkQuota()).toBe(1);
  expect(delivered.at(-1)).toMatchObject({ type: 'sms_quota_used' });
  expect(await service.checkQuota()).toBe(0);
  // Cheklanmagan tekin qism — ogohlantirish yo'q.
  await ds.getRepository(NotificationReminder).clear();
  quota = 0;
  expect(await service.checkQuota()).toBe(0);
});

it('tarifdagi tekin SMS qoldig‘i ham kerak summaga qo‘shiladi; to‘lov va xabarnoma — darhol xabar', async () => {
  const FREE = '77777777-7777-7777-7777-777777777774';
  // Oldingi testlar asosiy korxonani tekin rejimga o'tkazgan bo'lishi mumkin.
  await ds
    .getRepository(Company)
    .update({ id: COMPANY }, { smsBilling: 'at_cost' });
  await ds.getRepository(Company).save(
    ds.getRepository(Company).create({
      id: FREE,
      name: 'Tekin',
      smsBilling: 'included',
      customerSmsEnabled: true,
    }),
  );
  quota = 100;
  // 30 qism ishlatildi — 70 qism × 170 = 11 900 Cleanet hisobidan ketadi.
  await ds.getRepository(SmsMessage).insert({
    companyId: FREE,
    kind: 'ready',
    phoneTail: '1234',
    status: 'sent',
    segments: 30,
  });
  eskizBalance = 300_000;
  expect(await service.eskizHealth()).toMatchObject({
    freeLeftParts: 70,
    freeLeftCompanies: 1,
    freeLeftCost: 11_900,
    shortfall: 11_900,
  });

  // Korxona to'ladi — Eskiz yetmaydi: bitta xabar, takror hodisa xabar bermaydi.
  expect(
    await service.onTopupPaid({
      topupId: 'tp-1',
      companyId: FREE,
      amount: 100_000,
    }),
  ).toBe(true);
  expect(
    await service.onTopupPaid({
      topupId: 'tp-1',
      companyId: FREE,
      amount: 100_000,
    }),
  ).toBe(false);
  expect(delivered[0]).toMatchObject({ type: 'eskiz_balance_low', to: SUPER });
  expect(delivered[0].title).toContain('«Tekin»');

  // Yetarli bo'lsa — to'lovdan keyin xabar yo'q.
  eskizBalance = 1_000_000;
  expect(
    await service.onTopupPaid({
      topupId: 'tp-2',
      companyId: FREE,
      amount: 100_000,
    }),
  ).toBe(false);

  // Xabarnoma Eskiz'da pul yetmay to'xtadi — har xabarnomaga bitta xabar.
  const e = {
    campaignId: 'c-1',
    companyId: FREE,
    eskizCost: 50_000,
    eskizBalance: 20_000,
  };
  expect(await service.onPromoEskizLow(e)).toBe(true);
  expect(await service.onPromoEskizLow(e)).toBe(false);
  expect(delivered).toHaveLength(2);

  await ds.getRepository(Company).delete({ id: FREE });
  quota = 10;
});
