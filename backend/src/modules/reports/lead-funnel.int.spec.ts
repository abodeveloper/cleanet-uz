import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { User } from '../../entities/user.entity';
import { ReportsService } from './reports.service';
import { BusinessHealthService } from '../ai-assistant/health/business-health.service';

/**
 * Murojaatlar voronkasi — haqiqiy baza: manba bo'yicha sonlar, «soxta»
 * sanalmaydi, operator qo'ng'irog'i javob tezligiga kirmaydi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_lead_funnel`,
};
const COMPANY = '66666666-6666-6666-6666-666666666666';
let ds: DataSource;
let service: ReportsService;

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
  const op = await ds.getRepository(User).save(
    ds.getRepository(User).create({
      companyId: COMPANY,
      fullName: 'Operator Ali',
      phone: '+998933330002',
      passwordHash: 'x',
      role: UserRole.OPERATOR,
    }),
  );
  const person = await ds.getRepository(Customer).save(
    ds.getRepository(Customer).create({
      companyId: COMPANY,
      fullName: 'F',
      phoneNumber: '+998900009999',
    }),
  );
  await ds.query(
    `INSERT INTO customer_order_requests
       (company_id, customer_id, source, status, first_contact_at,
        first_contact_by_id, created_at, decline_reason)
     VALUES
       ($1, $2, 'missed_call', 'declined', now(), $3, now() - interval '30 minutes', 'price'),
       ($1, $2, 'telegram', 'converted', now(), $3, now() - interval '10 minutes', NULL),
       ($1, $2, 'call', 'pending', now(), $3, now(), NULL),
       ($1, $2, 'telegram', 'fake', NULL, NULL, now(), NULL)`,
    [COMPANY, person.id, op.id],
  );
  // Operator «Do'konga keldi» deb yozgan murojaat — o'z qatorida.
  await ds.query(
    `INSERT INTO customer_order_requests (company_id, customer_id, source, channel, status)
     VALUES ($1, $2, 'call', 'walk_in', 'declined')`,
    [COMPANY, person.id],
  );
  service = Object.assign(Object.create(ReportsService.prototype), {
    customerRepo: ds.getRepository(Customer),
    tenantService: { requireCompanyId: () => COMPANY },
  }) as ReportsService;
});

afterAll(async () => {
  await ds?.destroy();
});

it('voronka: manba bo‘yicha sonlar, soxta yo‘q, javob tezligi faqat kiruvchida', async () => {
  const res = await service.getLeadFunnel({});
  const by = Object.fromEntries(res.sources.map((s) => [s.source, s]));
  expect(by.telegram.total).toBe(1);
  expect(by.telegram.converted).toBe(1);
  expect(by.missed_call.lost).toBe(1);
  expect(by.call.open).toBe(1);
  expect(by.call.total).toBe(1);
  expect(by.walk_in.total).toBe(1);
  expect(by.call.medianFirstContactMin).toBeNull();
  expect(by.missed_call.medianFirstContactMin).toBeGreaterThanOrEqual(29);
  expect(res.declineReasons).toEqual([
    { reason: 'price', name: 'Narx qimmat', count: 1 },
  ]);
  expect(res.operators[0]).toMatchObject({
    name: 'Operator Ali',
    contacted: 3,
    converted: 1,
  });
  // 3 ta + «Do'konga keldi» qatori (soxta sanalmaydi).
  expect(res.newPeople.total).toBe(4);
});

it('«Natijalar»: jami (rejasiz), tezlik guruhi, operator, o‘tkazib yuborilgan qo‘ng‘iroq, baho', async () => {
  const op = await ds
    .getRepository(User)
    .findOneByOrFail({ fullName: 'Operator Ali' });
  const person = await ds
    .getRepository(Customer)
    .findOneByOrFail({ phoneNumber: '+998900009999' });
  // Reja — «keldi» ga kirmaydi; 3 soat oldin kelishilgan, hech kim qo'ng'iroq qilmagan.
  await ds.query(
    `INSERT INTO customer_order_requests
       (company_id, customer_id, source, status, owner_id, owner_at, callback_at, created_at)
     VALUES ($1, $2, 'outreach', 'pending', $3, now(), now() - interval '3 hours', now() - interval '4 hours')`,
    [COMPANY, person.id, op.id],
  );
  // Bot bahosi: 5 va 2 (izoh bilan).
  await ds.query(
    `INSERT INTO orders (company_id, customer_id, order_number, status, total_amount,
                         customer_rating, customer_rating_comment, customer_rated_at)
     VALUES ($1, $2, 1, 'completed', 100000, 5, NULL, now()),
            ($1, $2, 2, 'completed', 100000, 2, 'Kech olib kelishdi', now())`,
    [COMPANY, person.id],
  );
  Object.assign(service, { userRepo: ds.getRepository(User) });
  const res = await service.getLeadResults({});
  // telegram 1 + missed_call 1 + call 1 + walk_in 1 = 4 (soxta va reja yo'q).
  expect(res.summary.requests).toBe(4);
  expect(res.summary.converted).toBe(1);
  const fast = res.speed.find((s) => s.bucket === 'fast')!;
  const mid = res.speed.find((s) => s.bucket === 'mid')!;
  expect(fast.total).toBe(0);
  expect(mid).toMatchObject({ total: 2, converted: 1 });
  const ali = res.operators.find((o) => o.id === op.id)!;
  expect(ali).toMatchObject({
    took: 1,
    contacted: 3,
    converted: 1,
    missedCallbacks: 1,
  });
  expect(res.ratings).toMatchObject({ count: 2, average: 3.5 });
  expect(res.ratings.low[0]).toMatchObject({
    rating: 2,
    comment: 'Kech olib kelishdi',
  });
  expect(res.previous.requests).toBe(0);
});

it('tahlil: murojaat tekshiruvlari bazada ishlaydi; «javob kutmoqda» faqat haqiqiy kutish', async () => {
  const health = Object.assign(Object.create(BusinessHealthService.prototype), {
    db: ds,
  }) as unknown as Record<string, (c: string) => Promise<unknown>>;
  // Hammasi kichik namuna — topilma yo'q, lekin SQL xatosiz.
  expect(await health.leadConversion(COMPANY)).toBeNull();
  expect(await health.leadResponse(COMPANY)).toBeNull();
  expect(await health.lossReason(COMPANY)).toBeNull();
  // «Natijalar» testidagi reja murojaati: 3 soat oldin kelishilgan, hech kim qilmagan → 1 ta.
  expect(await health.missedCallbacks(COMPANY)).toBeNull();
  // 2 soatdan eski ochiq murojaat (operator yozgan qo'ng'iroq) — javob kutmaydi.
  await ds.query(
    `INSERT INTO customer_order_requests (company_id, source, status, created_at)
     VALUES ($1, 'missed_call', 'pending', now() - interval '5 hours')`,
    [COMPANY],
  );
  const q = (await health.customerQueues(COMPANY)) as { title: string } | null;
  expect(q?.title).toBe('1 ta murojaat 2 soatdan ko‘p javob kutmoqda');
});

it('«Boshqa masala» savdo hisobiga kirmaydi, alohida sanaladi', async () => {
  const before = await service.getLeadResults({});
  await ds.query(
    `INSERT INTO customer_order_requests (company_id, source, status, first_contact_at, created_at)
     VALUES ($1, 'call', 'not_order', now(), now())`,
    [COMPANY],
  );
  const after = await service.getLeadResults({});
  expect(after.summary.requests).toBe(before.summary.requests);
  expect(after.otherMatters).toBe(before.otherMatters + 1);
});

it('mijoz o‘zi bekor qilgan: sababli — yo‘qotilgan, «Xato yubordim» — voronkada YO‘Q', async () => {
  const person = await ds
    .getRepository(Customer)
    .findOneByOrFail({ phoneNumber: '+998900009999' });
  const before = await service.getLeadFunnel({});
  const tgBefore = before.sources.find((s) => s.source === 'telegram');
  await ds.query(
    `INSERT INTO customer_order_requests (company_id, customer_id, source, status, decline_reason, created_at)
     VALUES ($1, $2, 'telegram', 'cancelled', 'schedule', now()),
            ($1, $2, 'telegram', 'cancelled', 'mistake', now())`,
    [COMPANY, person.id],
  );
  const res = await service.getLeadFunnel({});
  const tg = res.sources.find((s) => s.source === 'telegram')!;
  expect(tg.total).toBe((tgBefore?.total ?? 0) + 1);
  expect(tg.lost).toBe((tgBefore?.lost ?? 0) + 1);
  expect(res.declineReasons).toContainEqual(
    expect.objectContaining({ reason: 'schedule', count: 1 }),
  );
  expect(res.declineReasons.find((r) => r.reason === 'mistake')).toBeUndefined();
});

it('operator sahifasi: ro‘yxat 30 ta, soni esa to‘liq', async () => {
  const op = await ds
    .getRepository(User)
    .findOneByOrFail({ fullName: 'Operator Ali' });
  const before = (await service.getLeadOperatorResults(op.id, {})).kpi;
  await ds.query(
    `INSERT INTO customer_order_requests
       (company_id, source, status, owner_id, first_contact_by_id, first_contact_at, created_at)
     SELECT $1, 'telegram', CASE WHEN n <= 9 THEN 'converted' ELSE 'pending' END,
            $2, $2, now(), now() - interval '45 minutes'
       FROM generate_series(1, 44) n`,
    [COMPANY, op.id],
  );
  const res = await service.getLeadOperatorResults(op.id, {});
  expect(res.kpi.slowReplies - before.slowReplies).toBe(44);
  expect(res.kpi.slowConverted - before.slowConverted).toBe(9);
  expect(res.kpi.missedCallbacks).toBe(before.missedCallbacks);
  expect(res.attention.filter((a) => a.kind === 'slow')).toHaveLength(30);
});

it('operatorning o‘zi: rahbar ko‘rgan raqam, oldingi davr, jamoa ismsiz', async () => {
  const ali = await ds
    .getRepository(User)
    .findOneByOrFail({ fullName: 'Operator Ali' });
  const alone = await service.getMyLeadResults(ali.id, { period: 'last7' } as never);
  expect(alone.team).toBeNull();
  expect(alone.weekly.every((w) => w.team === null)).toBe(true);

  const vali = await ds.getRepository(User).save(
    ds.getRepository(User).create({
      companyId: COMPANY,
      fullName: 'Operator Vali',
      phone: '+998933330003',
      passwordHash: 'x',
      role: UserRole.OPERATOR,
    }),
  );
  // Vali: shu haftada 2 ta (1 buyurtma), undan oldingi haftada 3 ta.
  await ds.query(
    `INSERT INTO customer_order_requests
       (company_id, source, status, owner_id, first_contact_by_id, first_contact_at, created_at)
     SELECT $1, 'telegram', CASE WHEN n = 1 THEN 'converted' ELSE 'pending' END, $2, $2,
            now() - make_interval(days => CASE WHEN n <= 2 THEN 1 ELSE 9 END) + interval '10 minutes',
            now() - make_interval(days => CASE WHEN n <= 2 THEN 1 ELSE 9 END)
       FROM generate_series(1, 5) n`,
    [COMPANY, vali.id],
  );
  const query = { period: 'last7' } as never;
  const mine = await service.getMyLeadResults(vali.id, query);
  const owner = await service.getLeadOperatorResults(vali.id, query);
  expect(mine.kpi).toEqual(owner.kpi);
  expect(mine.kpi).toMatchObject({
    took: 2,
    contacted: 2,
    converted: 1,
    medianFirstContactMin: 10,
  });
  expect(mine.previous).toMatchObject({ took: 3, converted: 0 });
  expect(mine.team).toMatchObject({ people: 2 });
  // Hamkasbning ismi ham, murojaatlar ro'yxati ham javobda yo'q.
  expect(JSON.stringify(mine)).not.toContain('Operator Ali');
  expect(mine).not.toHaveProperty('attention');
});

it('yozishmada jim qolgan mijoz — sabablarda alohida, ko‘tarilmagan qo‘ng‘iroq — yo‘q', async () => {
  const before = await service.getLeadFunnel({});
  await ds.query(
    `INSERT INTO customer_order_requests (company_id, source, status, decline_reason, created_at)
     VALUES ($1, 'bot_chat', 'unreachable', 'silent', now()),
            ($1, 'missed_call', 'unreachable', NULL, now())`,
    [COMPANY],
  );
  const res = await service.getLeadFunnel({});
  expect(res.declineReasons).toContainEqual(
    expect.objectContaining({ reason: 'silent', count: 1 }),
  );
  expect(res.declineReasons.length).toBe(before.declineReasons.length + 1);
});
