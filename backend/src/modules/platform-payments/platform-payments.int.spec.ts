import { join } from 'path';
import { DataSource } from 'typeorm';
import {
  SubscriptionInvoiceStatus,
  SubscriptionPaymentMethod,
} from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { SmsTopup } from '../../entities/sms-topup.entity';
import { SubscriptionInvoice } from '../../entities/subscription-invoice.entity';
import { PlatformPaymentsService } from './platform-payments.service';

/**
 * Kelgan pul ro‘yxati: obuna va SMS to‘ldirish bitta ro‘yxatda, Click'ga
 * yetmagan SMS urinishlari va platformaning o‘z korxonasi kirmaydi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_platform_payments`,
};
const A = '71111111-1111-4111-8111-111111111111';
const PLATFORM = '72222222-2222-4222-8222-222222222222';
let ds: DataSource;
let service: PlatformPaymentsService;

const day = (d: number) => new Date(Date.UTC(2026, 10, d, 9));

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
    companies.create({ id: A, name: 'Eco Wash' }),
    companies.create({ id: PLATFORM, name: 'Cleanet' }),
  ]);

  const inv = ds.getRepository(SubscriptionInvoice);
  const invoice = (companyId: string, amount: string, paidAt: Date) =>
    inv.create({
      companyId,
      amount,
      status: SubscriptionInvoiceStatus.PAID,
      method: SubscriptionPaymentMethod.CLICK,
      periodStart: day(1),
      periodEnd: day(30),
      paidAt,
    });
  await inv.save([
    invoice(A, '3000.00', day(5)),
    invoice(PLATFORM, '9999.00', day(6)),
  ]);

  const tops = ds.getRepository(SmsTopup);
  await tops.save([
    // To'langan Click.
    tops.create({
      companyId: A,
      amount: '100000.00',
      status: 'paid',
      method: 'click',
      paidAt: day(7),
      externalPrepareId: '1',
      externalId: 'c-77',
    }),
    // Super admin qo'lda.
    tops.create({
      companyId: A,
      amount: '50000.00',
      status: 'paid',
      method: 'manual',
      paidAt: day(8),
      note: 'Naqd berdi',
    }),
    // Click Prepare qildi, tasdiq kelmagan — kutilmoqda.
    tops.create({
      companyId: A,
      amount: '200000.00',
      status: 'pending',
      method: 'click',
      externalPrepareId: '2',
    }),
    // «To'lash» bosildi, Click ochilmadi — pulsiz urinish, ko'rinmaydi.
    tops.create({
      companyId: A,
      amount: '300000.00',
      status: 'cancelled',
      method: 'click',
    }),
    tops.create({
      companyId: A,
      amount: '300000.00',
      status: 'pending',
      method: 'click',
    }),
  ]);

  service = new PlatformPaymentsService(ds, {
    getIds: () => Promise.resolve([PLATFORM]),
  } as never);
});

afterAll(async () => {
  await ds?.destroy();
});

it('obuna va SMS bitta ro‘yxatda, to‘lov sanasi bo‘yicha; pulsiz urinish va platforma kirmaydi', async () => {
  const res = await service.findPaginated({});
  expect(res.meta.total).toBe(4);
  expect(res.data.map((r) => [r.kind, r.amount, r.status])).toEqual([
    ['sms', '50000.00', 'paid'],
    ['sms', '100000.00', 'paid'],
    ['subscription', '3000.00', 'paid'],
    ['sms', '200000.00', 'pending'],
  ]);
  expect(res.data[0]).toMatchObject({
    method: 'manual',
    companyName: 'Eco Wash',
    periodStart: null,
  });
});

it('turi, holati, qidiruv va sahifa bo‘yicha filtr', async () => {
  expect(
    (await service.findPaginated({ kind: 'subscription' })).meta.total,
  ).toBe(1);
  expect(
    (
      await service.findPaginated({
        kind: 'sms',
        status: SubscriptionInvoiceStatus.PAID,
      })
    ).meta.total,
  ).toBe(2);
  expect(
    (await service.findPaginated({ method: SubscriptionPaymentMethod.CLICK }))
      .meta.total,
  ).toBe(3);
  expect(
    (await service.findPaginated({ search: 'c-77' })).data.map((r) => r.amount),
  ).toEqual(['100000.00']);
  const page2 = await service.findPaginated({ page: 2, limit: 3 });
  expect(page2.data).toHaveLength(1);
  expect(page2.meta.total).toBe(4);
});

it('jamlanma: kelgan pul obuna va SMS ga bo‘linadi; holat filtri kartalarga ta’sir qilmaydi', async () => {
  const s = await service.getSummary({
    status: SubscriptionInvoiceStatus.PAID,
  });
  expect(s).toEqual({
    paidAmount: '153000.00',
    paidCount: 3,
    pendingAmount: '200000.00',
    pendingCount: 1,
    cancelledCount: 0,
    paidByKind: { subscription: '3000.00', sms: '150000.00' },
  });
  expect((await service.getSummary({ kind: 'sms' })).paidAmount).toBe(
    '150000.00',
  );
});
