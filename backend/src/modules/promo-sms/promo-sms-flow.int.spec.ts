import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { PromoSmsCampaign } from '../../entities/promo-sms-campaign.entity';
import { PromoSmsTemplate } from '../../entities/promo-sms-template.entity';
import { PromoSmsSenderService } from './promo-sms-sender.service';
import { PROMO_SMS_RULES_VERSION } from './promo-sms-rules';
import { PromoSmsService } from './promo-sms.service';

/**
 * Matn → tarqatma: tarqatma faqat TASDIQLANGAN matndan ochiladi va darhol
 * rejada bo'ladi; tasdiqlangan matn o'zgarmaydi, rad etilgani tuzatiladi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_promo_sms_flow`,
};
const COMPANY = '55555555-1111-4555-8555-555555555555';
const USER = '55555555-2222-4555-8555-555555555555';
/** Cleanet'ning Eskiz hisobi (`getLimit`) — testlar o'zgartiradi. */
let eskizBalance: number | null = 1_000_000;
/** Korxonaning SMS balansi — «Hozir» jo'natma shu bilan tekshiriladi. */
let companyBalance = 1_000_000;
const gifts: string[] = [];
let ds: DataSource;
let sms: PromoSmsService;

beforeAll(async () => {
  delete process.env.PROMO_SMS_DEV;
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
    .save(ds.getRepository(Company).create({ id: COMPANY, name: 'EcoWash' }));
  // Qoidalar qabul qilinmasa jo'natma ochilmaydi — alohida test pastda.
  await ds
    .getRepository(Company)
    .update({ id: COMPANY }, { promoSmsRulesVersion: PROMO_SMS_RULES_VERSION });
  await ds.getRepository(Customer).save(
    ds.getRepository(Customer).create({
      companyId: COMPANY,
      fullName: 'R',
      phoneNumber: '+998901112200',
      promoSmsConsentAt: new Date(),
    }),
  );
  const customerSms = {
    policy: async () => ({ off: null, alsoTelegram: true }),
    promoOff: async () => null,
    promoKeep: async () => 0,
    promoConsentsBySource: async () => ({ bot: 0, kabinet: 0, staff: 0 }),
  };
  const platform = {
    getSmsBalanceConfig: async () => ({
      markupPct: 20,
      topupMin: 1,
      serviceReserve: 0,
      topupEnabled: true,
      partPrice: 370,
    }),
  };
  const balanceMock = {
    balance: async () => companyBalance,
    grantPromoGift: async (c: string) => {
      gifts.push(c);
      return 20000;
    },
    configFor: async () => ({
      ...(await platform.getSmsBalanceConfig()),
      billing: 'included',
    }),
  };
  const sender = new PromoSmsSenderService(
    ds,
    { getLimit: async () => eskizBalance } as never,
    customerSms as never,
    balanceMock as never,
    platform as never,
    { get: () => 's' } as never,
    { customerChannels: async () => ({ serve: true, newWork: true }) } as never,
  );
  sms = new PromoSmsService(
    ds.getRepository(PromoSmsCampaign),
    ds.getRepository(PromoSmsTemplate),
    ds.getRepository(Company),
    ds,
    {} as never,
    customerSms as never,
    balanceMock as never,
    sender,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

it('tasdiqlanmagan matndan tarqatma ochilmaydi; tasdiqlangandan — darhol rejada', async () => {
  const t = await sms.createTemplate(COMPANY, USER, 'Bu hafta 15% chegirma');
  // Moderatorga izoh yo'q — Eskiz API uni yetkazmaydi (2026-12-02).
  expect(t).not.toHaveProperty('comment');
  // Lokalda moderatsiyaga ketmaydi — holat bo'sh.
  expect(t.moderation).toBeNull();
  await expect(
    sms.createCampaign(COMPANY, USER, {
      templateId: t.id,
      audience: { kind: 'all' },
    }),
  ).rejects.toMatchObject({
    response: { code: 'PROMO_SMS_NOT_APPROVED' },
  });

  await ds.query(
    `UPDATE promo_sms_templates SET moderation = 'approved', full_text = $2 WHERE id = $1`,
    [t.id, 'EcoWash: Bu hafta 15% chegirma'],
  );
  // Cleanet'ning Eskiz hisobi qoplamasa — forma oldindan aytadi, yaratilmaydi.
  eskizBalance = 100;
  expect(await sms.audiencePreview(COMPANY, { kind: 'all' }, 1)).toMatchObject({
    serviceLimited: true,
  });
  await expect(
    sms.createCampaign(COMPANY, USER, {
      templateId: t.id,
      audience: { kind: 'all' },
    }),
  ).rejects.toMatchObject({
    response: { code: 'PROMO_SMS_SERVICE_LIMIT' },
  });
  eskizBalance = 1_000_000;
  expect(await sms.audiencePreview(COMPANY, { kind: 'all' }, 1)).toMatchObject({
    serviceLimited: false,
  });

  const c = await sms.createCampaign(COMPANY, USER, {
    templateId: t.id,
    audience: { kind: 'all' },
  });
  expect(c).toMatchObject({
    status: 'scheduled',
    full: 'EcoWash: Bu hafta 15% chegirma',
  });

  // Matn o'chsa ham tarqatma nimani yuborganini aytadi.
  await sms.removeTemplate(COMPANY, t.id);
  expect(await sms.viewCampaign(COMPANY, c.id)).toMatchObject({
    templateId: null,
    text: 'Bu hafta 15% chegirma',
  });
});

it('tasdiqlangan matn o‘zgarmaydi, rad etilgani tuzatiladi', async () => {
  const t = await sms.createTemplate(COMPANY, USER, 'Birinchi');
  await ds.query(
    `UPDATE promo_sms_templates SET moderation = 'approved', full_text = 'EcoWash: Birinchi' WHERE id = $1`,
    [t.id],
  );
  await expect(
    sms.updateTemplate(COMPANY, t.id, 'Ikkinchi'),
  ).rejects.toMatchObject({
    response: { code: 'PROMO_SMS_TEMPLATE_LOCKED' },
  });
  await ds.query(
    `UPDATE promo_sms_templates SET moderation = 'rejected' WHERE id = $1`,
    [t.id],
  );
  expect(await sms.updateTemplate(COMPANY, t.id, 'Ikkinchi')).toMatchObject({
    text: 'Ikkinchi',
    moderation: null,
  });
});

it('rozi mijoz yo‘q tanlovga tarqatma ochilmaydi', async () => {
  const t = await sms.createTemplate(COMPANY, USER, 'Uchinchi');
  await ds.query(
    `UPDATE promo_sms_templates SET moderation = 'approved', full_text = 'EcoWash: Uchinchi' WHERE id = $1`,
    [t.id],
  );
  await expect(
    sms.createCampaign(COMPANY, USER, {
      templateId: t.id,
      audience: { kind: 'customers' },
    }),
  ).rejects.toMatchObject({ response: { code: 'PROMO_SMS_NO_RECIPIENTS' } });
});

it('Eskiz kabinetidan o‘chirilgan matn «moderatsiyada» qotib qolmaydi', async () => {
  const t = await sms.createTemplate(COMPANY, USER, 'To‘rtinchi');
  await ds.query(
    `UPDATE promo_sms_templates SET moderation = 'moderation', full_text = 'EcoWash: To''rtinchi',
       submitted_at = now() - interval '20 minutes' WHERE id = $1`,
    [t.id],
  );
  const fresh = await sms.createTemplate(COMPANY, USER, 'Beshinchi');
  await ds.query(
    `UPDATE promo_sms_templates SET moderation = 'moderation', full_text = 'EcoWash: Beshinchi', submitted_at = now() WHERE id = $1`,
    [fresh.id],
  );
  (sms as unknown as { eskiz: unknown }).eskiz = {
    listTemplates: async () => [],
  };
  process.env.PROMO_SMS_DEV = '1';
  try {
    await sms.refreshModeration();
  } finally {
    delete process.env.PROMO_SMS_DEV;
  }
  const list = await sms.listTemplates(COMPANY);
  expect(list.find((x) => x.id === t.id)).toMatchObject({
    moderation: null,
    missing: true,
  });
  // Hozirgina yuborilgani — hali kutiladi (ro'yxatga kechikib tushadi).
  expect(list.find((x) => x.id === fresh.id)).toMatchObject({
    moderation: 'moderation',
    missing: false,
  });
});

it('Eskiz’dan o‘chirilgan TASDIQLANGAN matn ham «topilmadi» bo‘ladi va tarqatma ochilmaydi', async () => {
  const t = await sms.createTemplate(COMPANY, USER, 'Oltinchi');
  await ds.query(
    `UPDATE promo_sms_templates SET moderation = 'approved', full_text = 'EcoWash: Oltinchi',
       submitted_at = now() - interval '1 day' WHERE id = $1`,
    [t.id],
  );
  (sms as unknown as { eskiz: unknown }).eskiz = {
    listTemplates: async () => [],
  };
  process.env.PROMO_SMS_DEV = '1';
  try {
    await sms.refreshModeration(COMPANY);
  } finally {
    delete process.env.PROMO_SMS_DEV;
  }
  expect(
    (await sms.listTemplates(COMPANY)).find((x) => x.id === t.id),
  ).toMatchObject({ moderation: null, missing: true });
  await expect(
    sms.createCampaign(COMPANY, USER, {
      templateId: t.id,
      audience: { kind: 'all' },
    }),
  ).rejects.toMatchObject({
    response: { code: 'PROMO_SMS_NOT_APPROVED' },
  });
});

it('Eskiz matnni qabul qilmasa — 400, qator saqlanmaydi (qayta bosganda nusxa yo‘q)', async () => {
  const before = await ds
    .getRepository(PromoSmsTemplate)
    .count({ where: { companyId: COMPANY } });
  const realEskiz = (sms as unknown as { eskiz: unknown }).eskiz;
  (sms as unknown as { eskiz: unknown }).eskiz = {
    submitTemplate: async () => {
      throw new Error('Eskiz: template invalid');
    },
  };
  process.env.PROMO_SMS_DEV = '1';
  try {
    await expect(
      sms.createTemplate(COMPANY, USER, 'Yettinchi'),
    ).rejects.toMatchObject({
      response: { code: 'PROMO_SMS_ESKIZ_FAILED' },
    });
  } finally {
    delete process.env.PROMO_SMS_DEV;
    (sms as unknown as { eskiz: unknown }).eskiz = realEskiz;
  }
  expect(
    await ds
      .getRepository(PromoSmsTemplate)
      .count({ where: { companyId: COMPANY } }),
  ).toBe(before);
});

it('qoidalar qabul qilinmaguncha jo‘natma ochilmaydi; qabul qilish kim va qachon yozadi', async () => {
  await ds
    .getRepository(Company)
    .update({ id: COMPANY }, { promoSmsRulesVersion: '2000-01-01' });
  const tpl = await ds
    .getRepository(PromoSmsTemplate)
    .findOneByOrFail({ companyId: COMPANY });
  await expect(
    sms.createCampaign(COMPANY, USER, {
      templateId: tpl.id,
      audience: { kind: 'all' },
    }),
  ).rejects.toMatchObject({
    response: { code: 'PROMO_SMS_RULES_NOT_ACCEPTED' },
  });
  expect((await sms.overview(COMPANY)).rulesAccepted).toBe(false);
  const o = await sms.acceptRules(COMPANY, USER);
  expect(o).toMatchObject({
    rulesAccepted: true,
    rulesVersion: PROMO_SMS_RULES_VERSION,
  });
  const c = await ds.getRepository(Company).findOneByOrFail({ id: COMPANY });
  expect(c.promoSmsRulesAcceptedBy).toBe(USER);
  expect(c.promoSmsRulesAcceptedAt).toBeInstanceOf(Date);
});

it('matndagi aksiya kodi jo‘natmani aksiyaga bog‘laydi; sahifada «kod bilan buyurtma berdi»', async () => {
  const [promo] = await ds.query<{ id: string }[]>(
    `INSERT INTO promotions (company_id, name, kind, code, reward_type, reward_value)
     VALUES ($1, 'Qish', 'code', 'QISH30', 'percent', 30) RETURNING id`,
    [COMPANY],
  );
  const t = await sms.createTemplate(
    COMPANY,
    USER,
    'qish30 kodi bilan 30% chegirma',
  );
  expect(
    (await sms.listTemplates(COMPANY)).find((x) => x.id === t.id)?.promotion,
  ).toMatchObject({
    id: promo.id,
    code: 'QISH30',
  });
  await ds.query(
    `UPDATE promo_sms_templates SET moderation = 'approved', full_text = $2 WHERE id = $1`,
    [t.id, 'EcoWash: qish30 kodi bilan 30% chegirma'],
  );
  const c = await sms.createCampaign(COMPANY, USER, {
    templateId: t.id,
    audience: { kind: 'all' },
  });
  const [customer] = await ds.query<{ id: string }[]>(
    `SELECT id FROM customers WHERE company_id = $1 LIMIT 1`,
    [COMPANY],
  );
  const sentAt = new Date(Date.now() - 3 * 24 * 3600 * 1000);
  await ds.query(
    `INSERT INTO promo_sms_deliveries (campaign_id, company_id, customer_id, status, submitted_at)
     VALUES ($1, $2, $3, 'delivered', $4)`,
    [c.id, COMPANY, customer.id, sentAt],
  );
  const [order] = await ds.query<{ id: string }[]>(
    `INSERT INTO orders (company_id, order_number, customer_id, status, subtotal_amount, total_amount, paid_amount)
     VALUES ($1, 9001, $2, 'completed', 200000, 140000, 0) RETURNING id`,
    [COMPANY, customer.id],
  );
  await ds.query(
    `INSERT INTO order_promotions (company_id, order_id, promotion_id, customer_id, source)
     VALUES ($1, $2, $3, $4, 'operator')`,
    [COMPANY, order.id, promo.id, customer.id],
  );
  const promoResult = {
    name: 'Qish',
    code: 'QISH30',
    days: 30,
    customers: 1,
    orders: 1,
    revenue: 140000,
  };
  expect((await sms.viewCampaign(COMPANY, c.id)).promo).toEqual(promoResult);
  // Ro'yxat ham shu sonni beradi; kodsiz jo'natmada — `null`, hali buyurtma
  // kelmaganida — nol (LEFT JOIN qatori buyurtma bo'lib sanalmaydi).
  const silent = await sms.createCampaign(COMPANY, USER, {
    templateId: t.id,
    audience: { kind: 'all' },
  });
  const list = await sms.listCampaigns(COMPANY);
  expect(list.find((x) => x.id === c.id)?.promo).toEqual(promoResult);
  expect(list.find((x) => x.id === silent.id)?.promo).toMatchObject({
    customers: 0,
    orders: 0,
    revenue: 0,
  });
  await sms.cancelCampaign(COMPANY, silent.id);
});

it('sovg‘a: rahbar sahifasida, jo‘natmasi yo‘q bo‘lsa; oddiy `overview` bermaydi', async () => {
  await ds.query(`DELETE FROM promo_sms_campaigns WHERE company_id = $1`, [
    COMPANY,
  ]);
  gifts.length = 0;
  await sms.overview(COMPANY);
  expect(gifts).toEqual([]);
  expect((await sms.ownerOverview(COMPANY)).giftGranted).toBe(20000);
  expect(gifts).toEqual([COMPANY]);
  // Yuborilgan jo'natmasi bor korxonaga — yo'q (bekor qilingani hisob emas).
  const [{ id: tpl }] = await ds.query<{ id: string }[]>(
    `SELECT id FROM promo_sms_templates WHERE company_id = $1 LIMIT 1`,
    [COMPANY],
  );
  await ds.query(
    `INSERT INTO promo_sms_campaigns (company_id, template_id, text, full_text, audience, status, created_by_id)
     VALUES ($1, $2, 'x', 'x', '{"kind":"all"}', 'sent', $3)`,
    [COMPANY, tpl, USER],
  );
  gifts.length = 0;
  expect((await sms.ownerOverview(COMPANY)).giftGranted).toBe(0);
  expect(gifts).toEqual([]);
  await ds.query(
    `DELETE FROM promo_sms_campaigns WHERE company_id = $1 AND text = 'x'`,
    [COMPANY],
  );
});

it('«Hozir» — balans yetmasa ochilmaydi; rejalashtirilgani yuborish paytida tekshiriladi', async () => {
  const t = await sms.createTemplate(COMPANY, USER, 'Balans sinovi matni');
  await ds.query(
    `UPDATE promo_sms_templates SET moderation = 'approved', full_text = $2 WHERE id = $1`,
    [t.id, 'EcoWash: Balans sinovi matni'],
  );
  companyBalance = 10;
  await expect(
    sms.createCampaign(COMPANY, USER, {
      templateId: t.id,
      audience: { kind: 'all' },
    }),
  ).rejects.toMatchObject({ response: { code: 'PROMO_SMS_BALANCE' } });
  const later = await sms.createCampaign(COMPANY, USER, {
    templateId: t.id,
    audience: { kind: 'all' },
    sendAt: new Date(Date.now() + 2 * 24 * 3600 * 1000),
  });
  expect(later.status).toBe('scheduled');
  await sms.cancelCampaign(COMPANY, later.id);
  companyBalance = 1_000_000;
});

it('har guruh soni va 30 kunlik chegaradagilar bitta shart bilan sanaladi', async () => {
  const [customer] = await ds.query<{ id: string }[]>(
    `SELECT id FROM customers WHERE company_id = $1 AND promo_sms_consent_at IS NOT NULL LIMIT 1`,
    [COMPANY],
  );
  const consented = Number(
    (
      await ds.query<{ n: string }[]>(
        `SELECT COUNT(*) AS n FROM customers WHERE company_id = $1 AND promo_sms_consent_at IS NOT NULL`,
        [COMPANY],
      )
    )[0].n,
  );
  const before = await sms.audiencePreview(COMPANY, { kind: 'all' }, 1);
  // Shu mijozga 30 kun ichida 2 ta yetkazilgan — chegarada.
  const [camp] = await ds.query<{ id: string }[]>(
    `SELECT id FROM promo_sms_campaigns WHERE company_id = $1 LIMIT 1`,
    [COMPANY],
  );
  await ds.query(`DELETE FROM promo_sms_deliveries WHERE customer_id = $1`, [
    customer.id,
  ]);
  const [camp2] = await ds.query<{ id: string }[]>(
    `INSERT INTO promo_sms_campaigns (company_id, created_by_id, text, full_text, audience, status, send_at)
     SELECT company_id, created_by_id, text, full_text, audience, 'sent', now() FROM promo_sms_campaigns WHERE id = $1
     RETURNING id`,
    [camp.id],
  );
  for (const cid of [camp.id, camp2.id]) {
    await ds.query(
      `INSERT INTO promo_sms_deliveries (campaign_id, company_id, customer_id, status, submitted_at)
       VALUES ($1, $2, $3, 'delivered', now() - interval '1 day')
       ON CONFLICT DO NOTHING`,
      [cid, COMPANY, customer.id],
    );
  }
  const after = await sms.audiencePreview(COMPANY, { kind: 'all' }, 1);
  expect(after.recipients + after.capped).toBe(consented);
  expect(after.capped).toBe(before.capped + 1);
  // Chegaradagilar ro'yxatda alohida: kim va qachondan yana oladi (eng
  // eski SMS + 30 kun = 29 kundan keyin).
  const people = await sms.audiencePeople(COMPANY, { kind: 'all' });
  const hit = people.capped.find((p) => p.id === customer.id);
  expect(hit).toBeDefined();
  expect(people.people.some((p) => p.id === customer.id)).toBe(false);
  const days = (new Date(hit!.nextAt!).getTime() - Date.now()) / 86_400_000;
  expect(Math.round(days)).toBe(29);
  // Korxonaga alohida chegara (super admin): 3 ta bo'lsa — endi chegarada emas.
  await ds.query(
    `UPDATE companies SET sms_promo_monthly_max = 3 WHERE id = $1`,
    [COMPANY],
  );
  const wider = await sms.audiencePreview(COMPANY, { kind: 'all' }, 1);
  expect(wider.capped).toBe(before.capped);
  await ds.query(
    `UPDATE companies SET sms_promo_monthly_max = NULL WHERE id = $1`,
    [COMPANY],
  );
  const counts = await sms.audienceCounts(COMPANY, 60);
  expect(Object.keys(counts).sort()).toEqual([
    'all',
    'customers',
    'inactive',
    'lapsed',
    'prospects',
    'regular',
  ]);
  expect(counts.all).toBe(after.recipients);
});

it('chiqarib tashlangan mijoz: son va narxdan chiqadi, ro‘yxatda qoladi, qidiruv topadi', async () => {
  const repo = ds.getRepository(Customer);
  const [c] = await repo.save([
    repo.create({
      companyId: COMPANY,
      fullName: 'Zarina Chiqarilgan',
      phoneNumber: '+998901119901',
      promoSmsConsentAt: new Date(),
    }),
    repo.create({
      companyId: COMPANY,
      fullName: 'Zafar Qolgan',
      phoneNumber: '+998901119902',
      promoSmsConsentAt: new Date(),
    }),
  ]);
  const base = await sms.audiencePreview(COMPANY, { kind: 'all' }, 1);
  expect(base.recipients).toBeGreaterThanOrEqual(2);
  const less = await sms.audiencePreview(
    COMPANY,
    { kind: 'all', exclude: [c.id] },
    1,
  );
  expect(less.recipients).toBe(base.recipients - 1);
  expect(less.estimate).toBeLessThan(base.estimate);
  // Ro'yxat chiqarilganni ham ko'rsatadi — rahbar qaytara olsin.
  const people = await sms.audiencePeople(COMPANY, {
    kind: 'all',
    exclude: [c.id],
  });
  expect(people.people.map((p) => p.id)).toContain(c.id);
  const byName = await sms.audiencePeople(COMPANY, { kind: 'all' }, 'zarina');
  expect(byName.people.map((p) => p.id)).toEqual([c.id]);
  const byPhone = await sms.audiencePeople(
    COMPANY,
    { kind: 'all' },
    '11 99 01',
  );
  expect(byPhone.people.map((p) => p.id)).toEqual([c.id]);
});

it('natija: kimga yetdi, yetmadi, ketmadi — guruh, sabab va qidiruv', async () => {
  const repo = ds.getRepository(Customer);
  const [a, b, d] = await repo.save([
    repo.create({
      companyId: COMPANY,
      fullName: 'Yetgan Odam',
      phoneNumber: '+998901118801',
      promoSmsConsentAt: new Date(),
    }),
    repo.create({
      companyId: COMPANY,
      fullName: 'Yetmagan Odam',
      phoneNumber: '+998901118802',
      promoSmsConsentAt: new Date(),
    }),
    repo.create({
      companyId: COMPANY,
      fullName: 'Ketmagan Odam',
      phoneNumber: '+998901118803',
      promoSmsConsentAt: new Date(),
    }),
  ]);
  const [{ id: tpl }] = await ds.query<{ id: string }[]>(
    `SELECT id FROM promo_sms_templates WHERE company_id = $1 LIMIT 1`,
    [COMPANY],
  );
  const [{ id: camp }] = await ds.query<{ id: string }[]>(
    `INSERT INTO promo_sms_campaigns (company_id, template_id, text, full_text, audience, status, created_by_id)
     VALUES ($1, $2, 'natija', 'natija', '{"kind":"all"}', 'sent', $3) RETURNING id`,
    [COMPANY, tpl, USER],
  );
  await ds.query(
    `INSERT INTO promo_sms_deliveries (campaign_id, company_id, customer_id, status, eskiz_status, error, submitted_at)
     VALUES ($1, $2, $3, 'delivered', 'DELIVRD', NULL, now()),
            ($1, $2, $4, 'failed', 'UNDELIV', NULL, now()),
            ($1, $2, $5, 'skipped', NULL, 'no_consent', NULL)`,
    [camp, COMPANY, a.id, b.id, d.id],
  );
  const all = await sms.campaignRecipients(COMPANY, camp, undefined, '');
  expect(all.counts).toEqual({
    all: 3,
    delivered: 1,
    failed: 1,
    waiting: 0,
    notSent: 1,
  });
  const by = new Map(all.people.map((p) => [p.customerId, p]));
  expect(by.get(a.id)).toMatchObject({ group: 'delivered', reason: null });
  expect(by.get(b.id)).toMatchObject({
    group: 'failed',
    reason: 'unreachable',
  });
  expect(by.get(d.id)).toMatchObject({ group: 'notSent', reason: 'noConsent' });
  expect(all.matched).toBe(3);
  // Sahifalash: keyingi sahifa qolganini beradi, jami o'zgarmaydi.
  const rest = await sms.campaignRecipients(COMPANY, camp, undefined, '', 2);
  expect(rest.people).toHaveLength(1);
  expect(rest.matched).toBe(3);
  expect(rest.people[0].id).toBe(all.people[2].id);
  const failed = await sms.campaignRecipients(COMPANY, camp, 'failed', '');
  expect(failed.people.map((p) => p.customerId)).toEqual([b.id]);
  expect(failed.matched).toBe(1);
  const found = await sms.campaignRecipients(
    COMPANY,
    camp,
    undefined,
    '118803',
  );
  expect(found.people.map((p) => p.customerId)).toEqual([d.id]);
  await expect(
    sms.campaignRecipients(
      '00000000-0000-4000-8000-000000000000',
      camp,
      undefined,
      '',
    ),
  ).rejects.toThrow();
});
