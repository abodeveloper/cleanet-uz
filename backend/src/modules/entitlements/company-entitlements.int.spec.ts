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
import { CompanyPlansService } from './company-plans.service';
import { CompanyFeaturesService } from '../../common/services/company-features.service';
import { CompanyPlans1794200000000 } from '../../migrations/1794200000000-CompanyPlans';
import { CompanyAiSettingsService } from '../ai-assistant/company-ai/company-ai-settings.service';
import { CompanyPlanLimits1794300000000 } from '../../migrations/1794300000000-CompanyPlanLimits';
import { CompanyPlanDailyAi1794400000000 } from '../../migrations/1794400000000-CompanyPlanDailyAi';
import { PlanDefault1794700000000 } from '../../migrations/1794700000000-PlanDefault';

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
let plans: CompanyPlansService;
let features: CompanyFeaturesService;
const ADMIN = { userId: null, role: 'super_admin', companyId: null } as never;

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
  plans = app.get(CompanyPlansService);
  features = app.get(CompanyFeaturesService);

  // Migratsiyaning o'zi: synchronize yaratgan sxemani olib tashlab, `up()`
  // bilan qayta quramiz — «Asosiy» qatori va FK shu yerdan keladi.
  const ds = app.get(DataSource);
  await ds.query(
    `ALTER TABLE companies DROP COLUMN plan_code, DROP COLUMN entitlement_overrides`,
  );
  await ds.query(`DROP TABLE company_plans`);
  const qr = ds.createQueryRunner();
  await new CompanyPlans1794200000000().up(qr);
  await new CompanyPlans1794200000000().up(qr); // qayta ishlasa ham buzilmaydi
  await new CompanyPlanLimits1794300000000().up(qr);
  await new CompanyPlanLimits1794300000000().up(qr);
  await new CompanyPlanDailyAi1794400000000().up(qr);
  await new CompanyPlanDailyAi1794400000000().up(qr);
  await new PlanDefault1794700000000().up(qr);
  await new PlanDefault1794700000000().up(qr);
  await qr.release();

  const companies = ds.getRepository(Company);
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
      source: 'plan',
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

  it('migratsiya: hamma korxona «Asosiy» tarifda, unda hamma funksiya', async () => {
    const list = await plans.list();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      code: 'basic',
      name: 'Asosiy',
      companies: 2,
    });
    expect(list[0].features).toHaveLength(13);
  });

  it('tarif berish: funksiya yopiladi, summa tarifdan; qo‘shimcha qaytaradi; band tarif o‘chmaydi', async () => {
    await plans.create(
      {
        code: 'start',
        name: 'Boshlang‘ich',
        monthlyPrice: 250000,
        features: ['customer_bot', 'kabinet', 'customer_sms'],
      },
      ADMIN,
    );
    expect(
      await plans.setCompanyPlan(ACTIVE, { planCode: 'start' }, ADMIN),
    ).toEqual({
      planCode: 'start',
      monthlyFee: '250000.00',
    });
    expect(await features.has(ACTIVE, 'promo_sms')).toBe(false);
    expect((await ctrl.forCompany(ACTIVE)).features.promo_sms).toMatchObject({
      reason: 'plan',
      source: 'none',
    });

    await plans.setOverride(
      ACTIVE,
      { feature: 'promo_sms', mode: 'grant' },
      ADMIN,
    );
    expect(await features.has(ACTIVE, 'promo_sms')).toBe(true);
    await plans.setOverride(
      ACTIVE,
      { feature: 'kabinet', mode: 'revoke' },
      ADMIN,
    );
    expect(await features.has(ACTIVE, 'kabinet')).toBe(false);

    await expect(plans.remove('start', ADMIN)).rejects.toThrow(
      /korxonalar bor/,
    );
    // FK: bazaning o'zi ham yo'q tarifni qabul qilmaydi.
    await expect(
      app
        .get(DataSource)
        .query(`UPDATE companies SET plan_code = 'yoq' WHERE id = $1`, [
          ACTIVE,
        ]),
    ).rejects.toThrow();
  });

  it('tarif chegarasi: bo‘sh — platformaniki; tarifda bo‘lsa korxona oladi, alohidasi ustun', async () => {
    // Migratsiyadan keyin «Asosiy»da chegara yo'q — deploy hech kimni o'zgartirmaydi.
    expect(await features.limits(EXPIRED)).toEqual({
      aiMonthlyUsd: null,
      aiDailyUserLimit: null,
      smsMonthlyLimit: null,
    });
    await plans.update(
      'basic',
      { aiMonthlyUsd: 12.5, aiDailyUserLimit: 7, smsMonthlyLimit: 40 },
      ADMIN,
    );
    expect(await features.limits(EXPIRED)).toEqual({
      aiMonthlyUsd: 12.5,
      aiDailyUserLimit: 7,
      smsMonthlyLimit: 40,
    });
    const listed = (await plans.list()).find((p) => p.code === 'basic');
    expect(listed).toMatchObject({
      aiMonthlyUsd: 12.5,
      aiDailyUserLimit: 7,
      smsMonthlyLimit: 40,
    });

    // Korxonaga alohida qiymat tarifdan ustun (`inheritLimit`).
    await app
      .get(DataSource)
      .query(
        `UPDATE companies SET ai_monthly_usd = 3, ai_daily_user_limit = 2 WHERE id = $1`,
        [EXPIRED],
      );
    // AI moduli bu konteynerda yo'q — `control` faqat bazani va tarifni o'qiydi.
    const companyAi = new CompanyAiSettingsService(
      app.get(DataSource).getRepository(Company),
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      features,
    );
    const ai = await companyAi.control(EXPIRED);
    expect(ai).toMatchObject({
      monthlyUsd: 3,
      monthlyUsdSource: 'company',
      dailyUser: 2,
      dailyUserSource: 'company',
    });
    await app
      .get(DataSource)
      .query(
        `UPDATE companies SET ai_monthly_usd = NULL, ai_daily_user_limit = NULL WHERE id = $1`,
        [EXPIRED],
      );
    expect(await companyAi.control(EXPIRED)).toMatchObject({
      monthlyUsd: 12.5,
      monthlyUsdSource: 'plan',
      dailyUser: 7,
      dailyUserSource: 'plan',
    });

    // Bo'sh qilinsa yana platformaniki.
    await plans.update(
      'basic',
      { aiMonthlyUsd: null, aiDailyUserLimit: null, smsMonthlyLimit: null },
      ADMIN,
    );
    expect(await features.limits(EXPIRED)).toEqual({
      aiMonthlyUsd: null,
      aiDailyUserLimit: null,
      smsMonthlyLimit: null,
    });
  });

  it('tarifni o‘chirish: korxonalari boshqa tarifga o‘tadi, summasi o‘zgarmaydi', async () => {
    // ACTIVE oldingi testdan «start»da (250 000).
    await expect(plans.remove('start', ADMIN, 'start')).rejects.toThrow(
      /Boshqa tarifni/,
    );
    await expect(plans.remove('start', ADMIN, 'yoq')).rejects.toThrow();
    expect(await plans.remove('start', ADMIN, 'basic')).toEqual({
      deleted: true,
      moved: 1,
    });
    const row = await app
      .get(DataSource)
      .getRepository(Company)
      .findOneByOrFail({ id: ACTIVE });
    expect(row.planCode).toBe('basic');
    expect(row.monthlyFee).toBe('250000.00');
    expect(await features.has(ACTIVE, 'promo_sms')).toBe(true);
    expect((await plans.list()).map((p) => p.code)).toEqual(['basic']);
    await expect(plans.remove('basic', ADMIN)).rejects.toThrow(
      /Yangi korxonalar/,
    );
  });

  it('asosiy tarif: migratsiya «basic»ni belgilaydi, belgi ko‘chadi, belgilangani o‘chmaydi', async () => {
    expect((await plans.list())[0]).toMatchObject({
      code: 'basic',
      isDefault: true,
    });
    expect(await features.defaultPlanCode()).toBe('basic');

    await plans.create(
      { code: 'pro', name: 'Pro', features: ['customer_bot'], isDefault: true },
      ADMIN,
    );
    const listed = await plans.list();
    expect(listed.filter((p) => p.isDefault).map((p) => p.code)).toEqual([
      'pro',
    ]);
    expect(await features.defaultPlanCode()).toBe('pro');
    await expect(
      plans.update('pro', { isDefault: false }, ADMIN),
    ).rejects.toThrow(/boshqa tarifni/);
    await expect(plans.remove('pro', ADMIN)).rejects.toThrow(
      /Yangi korxonalar/,
    );

    await plans.update('basic', { isDefault: true }, ADMIN);
    expect(await features.defaultPlanCode()).toBe('basic');
    expect(await plans.remove('pro', ADMIN)).toEqual({
      deleted: true,
      moved: 0,
    });
  });

  it('bog‘liq funksiyalar: kerakli funksiyasiz tarif saqlanmaydi', async () => {
    await expect(
      plans.create(
        { code: 'bad', name: 'Yomon', features: ['customer_bot_ai'] },
        ADMIN,
      ),
    ).rejects.toThrow(/kerakli/);
    // Kabinetga kirish yo'li (bot yoki SMS) bittasi yetadi.
    await expect(
      plans.update('basic', { features: ['kabinet'] }, ADMIN),
    ).rejects.toThrow(/kerakli/);
    await plans.update(
      'basic',
      { features: ['kabinet', 'customer_sms'] },
      ADMIN,
    );
    await expect(
      plans.update('basic', { features: ['promo_sms', 'kabinet'] }, ADMIN),
    ).rejects.toThrow(/kerakli/);
  });

  it('bog‘liq funksiyalar: korxona qo‘shimchasi ham buzilish keltirmaydi', async () => {
    await plans.create(
      {
        code: 'mini',
        name: 'Mini',
        features: ['customer_bot', 'kabinet', 'customer_sms'],
      },
      ADMIN,
    );
    await plans.setCompanyPlan(ACTIVE, { planCode: 'mini' }, ADMIN);
    await expect(
      plans.setOverride(
        ACTIVE,
        { feature: 'instagram_ai', mode: 'grant' },
        ADMIN,
      ),
    ).rejects.toThrow(/bog‘liq/);
    await plans.setOverride(
      ACTIVE,
      { feature: 'customer_bot_ai', mode: 'grant' },
      ADMIN,
    );
    await expect(
      plans.setOverride(
        ACTIVE,
        { feature: 'customer_bot', mode: 'revoke' },
        ADMIN,
      ),
    ).rejects.toThrow(/bog‘liq/);
    await plans.setOverride(
      ACTIVE,
      { feature: 'customer_bot_ai', mode: 'default' },
      ADMIN,
    );
    // Kabinet SMS kod bilan ham ochiladi — bot olinsa ham ishlaydi.
    await plans.setOverride(
      ACTIVE,
      { feature: 'customer_bot', mode: 'revoke' },
      ADMIN,
    );
    await expect(
      plans.setOverride(
        ACTIVE,
        { feature: 'customer_sms', mode: 'revoke' },
        ADMIN,
      ),
    ).rejects.toThrow(/bog‘liq/);
    expect(await features.has(ACTIVE, 'customer_sms')).toBe(true);
  });
});
