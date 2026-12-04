import { join } from 'path';
import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { TenantContext } from '../../common/context/tenant.context';
import { CommonModule } from '../../common/common.module';
import { SubscriptionStatus } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { CompanyEntitlementsController } from './company-entitlements.controller';
import { CompanyEntitlementsModule } from './company-entitlements.module';

/**
 * Modul HAQIQIY Nest konteynerida yig'iladi (DI — konstruktor bog'lanishlari
 * faqat yuklanishda tekshiriladi) va haqiqiy bazadan o'qiydi: sir ustunlari
 * javobga chiqmaydi, obuna va super admin o'chirgichi sababga aylanadi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_entitlements`,
};
const ACTIVE = '77777777-7777-7777-7777-777777777771';
const EXPIRED = '77777777-7777-7777-7777-777777777772';

let app: INestApplication;
let ctrl: CompanyEntitlementsController;

beforeAll(async () => {
  // Platforma kalitlarini ochish siri (`secret-box`); haqiqiy qiymat kerak emas.
  process.env.JWT_SECRET ||= 'entitlements-int-test';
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

  const moduleRef = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
      TypeOrmModule.forRoot({
        type: 'postgres',
        ...DB,
        entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
        synchronize: true,
        dropSchema: true,
      }),
      CommonModule,
      CompanyEntitlementsModule,
    ],
  }).compile();
  app = moduleRef.createNestApplication();
  await app.init();
  ctrl = app.get(CompanyEntitlementsController);

  const companies = app.get(DataSource).getRepository(Company);
  await companies.save([
    companies.create({
      id: ACTIVE,
      name: 'Faol',
      subscriptionStatus: SubscriptionStatus.ACTIVE,
      aiEnabled: false,
      telegramBotToken: 'sir-token',
      telegramBotUsername: 'faol_bot',
    }),
    companies.create({
      id: EXPIRED,
      name: 'Muddati tugagan',
      subscriptionStatus: SubscriptionStatus.ACTIVE,
      subscriptionExpiresAt: new Date('2020-01-01T00:00:00Z'),
    }),
  ]);
});

afterAll(async () => {
  await app?.close();
});

describe('Korxona imkoniyatlari — haqiqiy konteyner va baza', () => {
  it('super admin yo‘li: AI o‘chirilgan — `not_allowed`, bot ishlaydi, sir chiqmaydi', async () => {
    const e = await ctrl.forCompany(ACTIVE);
    expect(e.plan).toBe('basic');
    expect(e.features.ai_assistant).toEqual({
      active: false,
      reason: 'not_allowed',
      allowed: false,
    });
    expect(e.features.customer_bot.active).toBe(true);
    expect(JSON.stringify(e)).not.toContain('sir-token');
  });

  it('rahbar yo‘li (`me`): muddati tugagan korxona — yangi buyurtma va AI `subscription`', async () => {
    const e = await TenantContext.run({ companyId: EXPIRED } as never, () =>
      ctrl.mine(),
    );
    expect(e.features.ai_assistant.reason).toBe('subscription');
    expect(e.features.bot_ordering.reason).toBe('subscription');
  });
});
