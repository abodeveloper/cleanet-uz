import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { SmsBalanceEntry } from '../../entities/sms-balance-entry.entity';
import { SmsMessage } from '../../entities/sms-message.entity';
import { User } from '../../entities/user.entity';
import { PlatformSmsOverviewService } from './platform-sms-overview.service';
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
  body: string;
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
        inApp: {
          recipientId: string;
          type: string;
          title: string;
          body: string;
        }[],
      ) => {
        for (const n of inApp)
          delivered.push({
            companyId,
            type: n.type,
            title: n.title,
            body: n.body,
            to: n.recipientId,
          });
      },
    } as never,
    {
      byRole: async (companyId: string, role: UserRole) =>
        (await users.find({ where: { companyId, role } })).map((u) => u.id),
      // Xabarnoma huquqi — standart: faqat rahbar.
      byAction: async (companyId: string) =>
        (
          await users.find({
            where: { companyId, role: UserRole.COMPANY_ADMIN },
          })
        ).map((u) => u.id),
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

it('balans tugagach to‘ldirilgan — eski rad etish uchun «tugadi» demaydi', async () => {
  await ds.getRepository(SmsMessage).insert({
    companyId: COMPANY,
    kind: 'ready',
    phoneTail: '1234',
    status: 'no_balance',
  });
  await credit(100_000);
  expect(await service.checkCompanies()).toBe(0);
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
  expect(delivered[0].body).toContain('tekin');
});

it('tannarx rejimida «balans kam» matni tekin SMS haqida gapirmaydi', async () => {
  await ds
    .getRepository(Company)
    .update({ id: COMPANY }, { smsBilling: 'at_cost' });
  await credit(5_000);
  expect(await service.checkCompanies()).toBe(1);
  expect(delivered[0]).toMatchObject({ type: 'sms_balance_low', to: ADMIN });
  expect(delivered[0].body).not.toContain('tekin');
});

it('rejalashtirilgan xabarnoma boshlanmadi — huquqi borlarga bitta xabar, sabab bilan', async () => {
  const e = { campaignId: 'c-1', companyId: COMPANY, reason: 'balance' };
  expect(await service.onPromoStopped(e)).toBe(true);
  expect(await service.onPromoStopped(e)).toBe(false); // takror — yo'q
  expect(delivered).toEqual([
    expect.objectContaining({
      companyId: COMPANY,
      type: 'promo_sms_stopped',
      to: ADMIN,
    }),
  ]);
  expect(delivered[0].body).toContain('balans');
  expect(delivered[0].body).toContain('Pul yechilmadi');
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

describe('«SMS xizmati» (super admin) — korxona sahifasi va Eskiz hukmi bilan bir raqamlar', () => {
  const overview = (eskiz?: unknown) =>
    new PlatformSmsOverviewService(
      ds,
      service,
      {
        policy: async () => ({ off: null, billing: 'included', limit: 50 }),
      } as never,
      {
        getSmsBalanceConfig: async () => ({
          servicePartPrice: 170,
          markupPct: 20,
        }),
      } as never,
      { getIds: async () => [PLATFORM] } as never,
      eskiz as never,
    );

  it('balans, to‘ldirish, sovg‘a, shu oy sarfi; platforma korxonasi chiqmaydi', async () => {
    // `policy` stub'i bilan bir rejim (foyda SQL'i ustamani ustundan oladi).
    await ds
      .getRepository(Company)
      .update({ id: COMPANY }, { smsBilling: 'included', smsMarkupPct: null });
    const entries = ds.getRepository(SmsBalanceEntry);
    await entries.insert([
      { companyId: COMPANY, kind: 'topup', amount: '100000.00', ref: 'o1' },
      { companyId: COMPANY, kind: 'gift', amount: '20000.00', ref: 'o2' },
      // Buyurtma SMS'i balansdan: band + yakuniy narx (`sms:` qatorlari).
      { companyId: COMPANY, kind: 'reserve', amount: '-250.00', ref: 'sms:o3' },
      { companyId: COMPANY, kind: 'settle', amount: '46.00', ref: 'sms:o3' },
    ]);
    const msgs = ds.getRepository(SmsMessage);
    await msgs.insert([
      {
        companyId: COMPANY,
        kind: 'ready',
        phoneTail: '1111',
        status: 'sent',
        segments: 1,
        billed: 'balance',
        cost: '204.00',
        eskizCost: '170.00',
      },
      {
        companyId: COMPANY,
        kind: 'ready',
        phoneTail: '2222',
        status: 'sent',
        segments: 2,
        billed: 'quota',
      },
      {
        companyId: COMPANY,
        kind: 'debt',
        phoneTail: '3333',
        status: 'no_balance',
        segments: 1,
      },
    ]);
    await ds.query(
      `INSERT INTO promo_sms_campaigns (company_id, status, reserved, cost, started_at)
       VALUES ($1, 'sent', 9000, 8920, now()), ($1, 'sending', 4000, NULL, now())`,
      [COMPANY],
    );
    await ds.query(
      `UPDATE promo_sms_campaigns SET eskiz_cost = 7433 WHERE company_id = $1 AND cost = 8920`,
      [COMPANY],
    );
    const o = await overview().overview();
    expect(o.companies.map((c) => c.id)).toEqual([COMPANY]);
    const c = o.companies[0];
    expect(c).toMatchObject({ balance: 119796, toppedUp: 100000, gift: 20000 });
    expect(c.month).toMatchObject({
      parts: 3,
      partsFromBalance: 1,
      partsFree: 2,
      serviceSpent: 204,
      promoSends: 2,
      promoSpent: 8920,
      promoHeld: 4000,
      spent: 204 + 8920 + 4000,
      notSent: 1,
      noBalance: 1,
      toppedUp: 100000,
      // Daromad = yechilgan − Eskiz tannarxi (ikkalasi ham yozilgan — aniq).
      revenue: 204 - 170 + (8920 - 7433),
      revenueApprox: false,
    });
    // Platforma jami — Eskiz hukmi bilan bir manba.
    expect(o.prepaidTotal).toBe((await service.eskizHealth()).prepaidTotal);
    expect(o.month).toMatchObject({
      freeParts: 2,
      freeCostApprox: 340,
      topups: 1,
    });

    // Foyda — korxona qatorlari bilan bir qoida. Eskiz ulanmagan: «boshqa» yo'q, ≈.
    expect(o.profit).toMatchObject({
      charged: 204 + 8920,
      markup: c.month.revenue,
      freeParts: 2,
      freeCost: 340,
      gift: 20000,
      other: null,
      pendingHeld: 4000,
      approx: true,
    });
    // Eskiz haqiqiy sarfi bilan: yakunlanmagan xabarnoma tannarxi (4000 / 1.2)
    // jamidan ayiriladi, qolgan farq — «boshqa» (xodim kodi, sinov SMS).
    const [y, mo] = o.period.split('-').map(Number);
    const p = await overview({
      totalByMonth: async (year: number) => ({
        data:
          year === y
            ? [
                {
                  year: y,
                  month: mo,
                  total_spent: 170 + 7433 + 340 + 3333 + 500,
                },
              ]
            : [],
      }),
    }).profitFor(o.period);
    expect(p).toMatchObject({ other: 500, net: 1521 - 340 - 500 - 20000 });
    expect(p.net).toBeLessThan(0); // zarar nolga qirqilmaydi
  });

  it('tannarx yozilmagan eski SMS — ustamadan taxmin; o‘tgan oy alohida', async () => {
    const before = (await overview().overview()).companies[0].month.revenue;
    await ds.getRepository(SmsMessage).insert({
      companyId: COMPANY,
      kind: 'ready',
      phoneTail: '5555',
      status: 'sent',
      segments: 1,
      billed: 'balance',
      cost: '240.00',
    });
    const o = await overview().overview();
    // 240 / 1.2 = 200 tannarx → +40 daromad, «taxminan».
    expect(o.companies[0].month.revenue - before).toBe(40);
    expect(o.companies[0].month.revenueApprox).toBe(true);
    expect(o.month.revenueApprox).toBe(true);
    const past = await overview().overview('2020-01');
    expect(past.period).toBe('2020-01');
    expect(past.month).toMatchObject({ revenue: 0, parts: 0, spent: 0 });
  });

  it('korxona nima jo‘natdi — turi, raqam oxiri, holat; matn yo‘q', async () => {
    await ds.getRepository(SmsMessage).insert({
      companyId: COMPANY,
      kind: 'on_way',
      phoneTail: '4444',
      status: 'sent',
      segments: 1,
      billed: 'quota',
    });
    const r = await overview().companyMessages(COMPANY);
    expect(r.service[0]).toMatchObject({
      kind: 'on_way',
      phoneTail: '4444',
      status: 'sent',
      billed: 'quota',
    });
    expect(Object.keys(r.service[0])).not.toContain('text');
  });
});
