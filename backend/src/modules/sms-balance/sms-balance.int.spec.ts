import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { SmsTopup } from '../../entities/sms-topup.entity';
import { SmsBalanceService } from './sms-balance.service';

/**
 * SMS balansi — pul: kirim bitta (Click qayta ursa ham), band qilish
 * balansdan oshmaydi (parallel ham), yakun farqni qaytaradi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_sms_balance`,
};
const COMPANY = '88888888-8888-4888-8888-888888888888';
const ADMIN_ID = '99999999-9999-4999-8999-999999999999';
const ADMIN = {
  userId: '99999999-9999-4999-8999-999999999999',
  role: 'super_admin',
} as never;
let ds: DataSource;
let service: SmsBalanceService;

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
  const platform = {
    getSmsBalanceConfig: async () => ({
      markupPct: 20,
      topupMin: 100000,
      serviceReserve: 300000,
      topupEnabled: true,
      promoGift: 20000,
    }),
    isClickCheckoutReady: async () => true,
    getClickConfig: async () => ({ serviceId: '1', merchantId: '2' }),
  };
  const audit = { record: async () => undefined };
  service = new SmsBalanceService(
    ds.getRepository(SmsTopup),
    ds.getRepository('SmsBalanceEntry') as never,
    ds.getRepository(Company),
    platform as never,
    audit as never,
    { get: () => 'https://app.test' } as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

it('Click Complete ikki marta — kirim bitta', async () => {
  const t = await ds.getRepository(SmsTopup).save(
    ds.getRepository(SmsTopup).create({
      companyId: COMPANY,
      amount: '150000.00',
      status: 'pending',
      method: 'click',
    }),
  );
  await Promise.all([
    service.confirmClickTopup(t.id, 'c1'),
    service.confirmClickTopup(t.id, 'c1'),
  ]);
  await service.confirmClickTopup(t.id, 'c1');
  expect(await service.balance(COMPANY)).toBe(150000);
  expect(
    (await ds.getRepository(SmsTopup).findOneByOrFail({ id: t.id })).status,
  ).toBe('paid');
});

it('band qilish balansdan oshmaydi — ikki parallel rassilkadan bittasi o‘tadi', async () => {
  const [a, b] = await Promise.all([
    service.reserve(COMPANY, 'd1', 100000),
    service.reserve(COMPANY, 'd2', 100000),
  ]);
  expect([a, b].filter(Boolean)).toHaveLength(1);
  expect(await service.balance(COMPANY)).toBe(50000);
});

it('yakun: haqiqiy narx past — farq qaytadi; takror yakun ikkinchi yozuv bermaydi', async () => {
  // Band qilish 0 so'mga ham yozilmaydi.
  expect(await service.reserve(COMPANY, 'd3', 0)).toBe(false);
  // Oldingi testda qaysi rassilka (d1/d2) o'tgan bo'lsa — o'sha.
  const reservedRef = (
    await ds.query(
      `SELECT ref FROM sms_balance_entries WHERE kind = 'reserve' LIMIT 1`,
    )
  )[0].ref;
  await service.settle(COMPANY, reservedRef, 60000);
  await service.settle(COMPANY, reservedRef, 60000);
  expect(await service.balance(COMPANY)).toBe(90000);
  // Yakunlangan rassilkani «qaytarish» hech narsa qilmaydi.
  await service.release(COMPANY, reservedRef);
  expect(await service.balance(COMPANY)).toBe(90000);
});

it('yuborilmadi — band qilingan to‘liq qaytadi (bir marta)', async () => {
  expect(await service.reserve(COMPANY, 'd4', 40000)).toBe(true);
  expect(await service.balance(COMPANY)).toBe(50000);
  await service.release(COMPANY, 'd4');
  await service.release(COMPANY, 'd4');
  expect(await service.balance(COMPANY)).toBe(90000);
});

it('qo‘lda: sababsiz rad, manfiyga tushirmaydi, musbat — to‘lov qatori bilan', async () => {
  await expect(
    service.manualAdjust(COMPANY, 10000, ' ', ADMIN),
  ).rejects.toThrow();
  await expect(
    service.manualAdjust(COMPANY, -100000, 'xato', ADMIN),
  ).rejects.toThrow();
  await service.manualAdjust(COMPANY, 10000, 'naqd to‘ladi', ADMIN);
  await service.manualAdjust(COMPANY, -5000, 'tuzatish', ADMIN);
  expect(await service.balance(COMPANY)).toBe(95000);
  expect(
    await ds
      .getRepository(SmsTopup)
      .count({ where: { method: 'manual', status: 'paid' } }),
  ).toBe(1);
});

it('qo‘lda: tugma ikki marta bosilsa — bitta qator', async () => {
  const before = await service.balance(COMPANY);
  await Promise.all([
    service.manualAdjust(COMPANY, 5000, 'naqd, takror', ADMIN),
    service.manualAdjust(COMPANY, 5000, 'naqd, takror', ADMIN),
  ]);
  expect(await service.balance(COMPANY)).toBe(before + 5000);
  await service.manualAdjust(COMPANY, 5000, 'naqd, ikkinchi to‘lov', ADMIN);
  expect(await service.balance(COMPANY)).toBe(before + 10000);
});

it('qaytarilgan rassilka keyin yakunlanmaydi (pul ikki marta qaytmaydi)', async () => {
  const before = await service.balance(COMPANY);
  expect(await service.reserve(COMPANY, 'd5', 30000)).toBe(true);
  await service.release(COMPANY, 'd5');
  await service.settle(COMPANY, 'd5', 10000);
  expect(await service.balance(COMPANY)).toBe(before);
});

it('Click qaytishi — boshlangan sahifaga, ro‘yxatdagi manzildan', async () => {
  const user = {
    userId: ADMIN_ID,
    role: 'company_admin',
    companyId: COMPANY,
  } as never;
  const promo = await service.createClickTopup(COMPANY, 150000, user, 'promo');
  expect(decodeURIComponent(promo.paymentUrl)).toContain(
    'https://app.test/promo-sms?smsPaid=1',
  );
  const plain = await service.createClickTopup(COMPANY, 150000, user);
  expect(decodeURIComponent(plain.paymentUrl)).toContain(
    'https://app.test/sms?smsPaid=1',
  );
  const auto = await service.createClickTopup(COMPANY, 150000, user, 'auto');
  expect(decodeURIComponent(auto.paymentUrl)).toContain(
    'https://app.test/sms/auto?smsPaid=1',
  );
  // Eski ochiq sahifa eski kalitni yuboradi — yangi tabga qaytadi.
  const legacy = await service.createClickTopup(COMPANY, 150000, user, 'sms');
  expect(decodeURIComponent(legacy.paymentUrl)).toContain(
    'https://app.test/sms/auto?smsPaid=1',
  );
});

it('shu oy xabarnoma: hisoblangan narx + narxi hali aniqlanmaganining band puli', async () => {
  const ins = (
    status: string,
    reserved: number,
    cost: number | null,
    startedAt: string,
  ) =>
    ds.query(
      `INSERT INTO promo_sms_campaigns (company_id, status, reserved, cost, started_at) VALUES ($1, $2, $3, $4, ${startedAt})`,
      [COMPANY, status, reserved, cost],
    );
  await ins('sent', 9000, 8920, 'now()');
  await ins('sending', 4000, null, 'now()');
  await ins('cancelled', 3000, null, 'now()');
  await ins('sent', 7000, 7000, `now() - interval '45 days'`);
  const o = await service.overview(COMPANY);
  expect(o.promoThisMonth).toEqual({ spent: 8920, held: 4000 });
});

it('sovg‘a jami — tarix qirqilsa ham, ikkinchi marta yozilmaydi', async () => {
  const before = (await service.overview(COMPANY)).gift;
  expect(await service.grantPromoGift(COMPANY)).toBe(20000);
  expect(await service.grantPromoGift(COMPANY)).toBe(0);
  expect((await service.overview(COMPANY)).gift).toBe(before + 20000);
});

describe('hisob ko‘rinishi — raqamlar balansga mos', () => {
  const CO = '88888888-8888-4888-8888-8888888888c2';
  const row = (kind: string, amount: number, ref: string, at: string) =>
    ds.query(
      `INSERT INTO sms_balance_entries (company_id, kind, amount, ref, created_at) VALUES ($1, $2, $3, $4, ${at})`,
      [CO, kind, amount, ref],
    );
  const LAST_MONTH = `date_trunc('month', now() AT TIME ZONE 'Asia/Tashkent') AT TIME ZONE 'Asia/Tashkent' - interval '1 day'`;

  it('o‘tgan oy SMS’ining farqi shu oyda qaytsa ham sarf manfiy chiqmaydi; yuborilmagani sanalmaydi', async () => {
    await row('topup', 100000, 'acc-top', `now() - interval '70 days'`);
    await row('reserve', -204, 'sms:old', LAST_MONTH);
    await row('settle', 55, 'sms:old', 'now()');
    await row('reserve', -204, 'sms:rel', 'now()');
    await row('release', 204, 'sms:rel', 'now()');
    let o = await service.overview(CO);
    expect(o.serviceThisMonth).toEqual({ count: 0, spent: 0 });
    await row('reserve', -204, 'sms:new', 'now()');
    o = await service.overview(CO);
    expect(o.serviceThisMonth).toEqual({ count: 1, spent: 204 });
  });

  it('tarix yig‘indisi balansga teng, buyurtma SMS’lari oylik qatorda', async () => {
    const campaign = '77777777-7777-4777-8777-777777777777';
    await row('reserve', -9000, campaign, 'now()');
    await row('settle', 80, campaign, 'now()');
    const o = await service.overview(CO);
    expect(o.history.reduce((s, h) => s + h.amount, 0)).toBe(o.balance);
    const months = o.history.filter((h) => h.kind === 'service');
    expect(months.map((m) => m.amount)).toEqual([-204, -149]);
    expect(o.history.find((h) => h.kind === 'spent')).toMatchObject({
      amount: -8920,
      campaignId: campaign,
    });
    expect(o.historyTruncated).toBe(false);
  });

  it('uzun tarix: yakuni kesilmaydi va ro‘yxat to‘liq emasligi aytiladi', async () => {
    await ds.query(
      `INSERT INTO sms_balance_entries (company_id, kind, amount, ref, created_at)
       SELECT $1, k.kind, k.amount, 'bulk-' || g, now() - (g || ' hours')::interval
         FROM generate_series(1, 205) g,
              (VALUES ('reserve', -100), ('settle', 10)) AS k(kind, amount)`,
      [CO],
    );
    const o = await service.overview(CO);
    expect(o.historyTruncated).toBe(true);
    expect(o.history.filter((h) => h.kind === 'held')).toHaveLength(0);
    expect(o.history.some((h) => h.kind === 'topup')).toBe(false);
  });
});
