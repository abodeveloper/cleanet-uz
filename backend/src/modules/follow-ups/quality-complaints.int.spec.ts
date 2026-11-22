import { join } from 'path';
import { DataSource } from 'typeorm';
import {
  CustomerFollowUpStatus,
  CustomerSatisfaction,
  FollowUpKind,
  OrderLifecycleStatus,
  UserRole,
} from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { CustomerFollowUp } from '../../entities/customer-follow-up.entity';
import { Order } from '../../entities/order.entity';
import { QualityComplaint } from '../../entities/quality-complaint.entity';
import { User } from '../../entities/user.entity';
import { QualityComplaintsService } from './quality-complaints.service';

/**
 * Sifat shikoyati — ISH, haqiqiy baza ustida: bot bahosi va qo'ng'iroq
 * bitta shikoyatga tushadi, xabar bitta, yechim va qayta ochish.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_complaints`,
};

const COMPANY = '55555555-5555-5555-5555-555555555555';
let ds: DataSource;
let service: QualityComplaintsService;
const deliver = jest.fn();
let admin: User;
let customer: Customer;
let seq = 100;

async function ensureTestDatabase(): Promise<void> {
  const root = new DataSource({
    type: 'postgres',
    host: DB.host,
    port: DB.port,
    username: DB.username,
    password: DB.password,
    database: 'postgres',
  });
  await root.initialize();
  const exists = await root.query('SELECT 1 FROM pg_database WHERE datname = $1', [DB.database]);
  if (exists.length === 0) await root.query(`CREATE DATABASE "${DB.database}"`);
  await root.destroy();
}

async function order(rating: number | null, reason: string | null = null) {
  seq += 1;
  return ds.getRepository(Order).save(
    ds.getRepository(Order).create({
      companyId: COMPANY,
      customerId: customer.id,
      orderNumber: seq,
      status: OrderLifecycleStatus.COMPLETED,
      customerRating: rating,
      customerRatedAt: rating ? new Date() : null,
      customerRatingReason: reason,
      customerRatingComment: rating ? 'Hid ketmagan' : null,
    } as Partial<Order>),
  );
}

const user = { userId: '', companyId: COMPANY, role: UserRole.COMPANY_ADMIN } as never;

beforeAll(async () => {
  await ensureTestDatabase();
  ds = new DataSource({
    type: 'postgres',
    host: DB.host,
    port: DB.port,
    username: DB.username,
    password: DB.password,
    database: DB.database,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  await ds.getRepository(Company).save(
    ds.getRepository(Company).create({ id: COMPANY, name: 'Sinov', phone: '+998712000001' }),
  );
  admin = await ds.getRepository(User).save(
    ds.getRepository(User).create({
      companyId: COMPANY,
      fullName: 'Rahbar',
      phone: '+998933330001',
      passwordHash: 'x',
      role: UserRole.COMPANY_ADMIN,
    }),
  );
  (user as { userId: string }).userId = admin.id;
  customer = await ds.getRepository(Customer).save(
    ds.getRepository(Customer).create({
      companyId: COMPANY,
      fullName: 'Otabek',
      phoneNumber: '+998901234500',
    }),
  );
  service = new QualityComplaintsService(
    ds.getRepository(QualityComplaint),
    ds.getRepository(Order),
    ds.getRepository(User),
    { requireCompanyId: () => COMPANY } as never,
    { supervisors: jest.fn().mockResolvedValue([admin.id]) } as never,
    { deliver } as never,
    { can: async () => true } as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

beforeEach(async () => {
  deliver.mockReset();
  await ds.query('DELETE FROM quality_complaints');
  await ds.query('DELETE FROM customer_follow_ups');
  await ds.query('DELETE FROM orders');
});

async function call(orderId: string, satisfaction: CustomerSatisfaction | null) {
  await ds.getRepository(CustomerFollowUp).save(
    ds.getRepository(CustomerFollowUp).create({
      companyId: COMPANY,
      customerId: customer.id,
      orderId,
      operatorId: admin.id,
      kind: FollowUpKind.QUALITY,
      status: CustomerFollowUpStatus.COMPLETED,
      scheduledAt: new Date(),
      completedAt: new Date(),
      satisfaction,
    }),
  );
}

const all = () => ds.getRepository(QualityComplaint).find({ where: { companyId: COMPANY } });

describe('sifat shikoyati', () => {
  it('botdagi past baho va qo‘ng‘iroqdagi «norozi» — BITTA shikoyat, xabarsiz (botniki router yuborgan)', async () => {
    const o = await order(2, 'stain');
    await service.openFromBot(COMPANY, o.id);
    await service.openFromBot(COMPANY, o.id); // navbat qayta urdi
    await service.openFromCall({
      companyId: COMPANY,
      orderId: o.id,
      customerId: customer.id,
      customerName: 'Otabek',
      note: 'Dog‘ qolgan',
      reason: null,
      userId: admin.id,
    });
    const rows = await all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ fromBot: true, fromCall: true, botRating: 2, reason: 'stain' });
    expect(rows[0].log.map((e) => e.kind)).toEqual(['bot', 'call']);
    expect(deliver).not.toHaveBeenCalled();
  });

  it('yuqori baho shikoyat ochmaydi', async () => {
    const o = await order(5);
    await service.openFromBot(COMPANY, o.id);
    expect(await all()).toHaveLength(0);
  });

  it('qo‘ng‘iroqdan yangi shikoyat — rahbar va menejerga bitta xabar, havola shikoyatga', async () => {
    const o = await order(null);
    await service.openFromCall({
      companyId: COMPANY,
      orderId: o.id,
      customerId: customer.id,
      customerName: 'Otabek',
      note: 'Kech olib kelishdi',
      reason: 'late',
      userId: admin.id,
    });
    expect(await all()).toHaveLength(1);
    expect(deliver).toHaveBeenCalledTimes(1);
    const n = deliver.mock.calls[0][1][0];
    expect(n.data.msg).toBe('quality_complaint');
    expect(n.data.url).toBe(`/follow-ups/complaints?order=${o.id}`);
    expect(n.data.ratingReason).toBe('late');
  });

  it('yechim: «asossiz» izohsiz yopilmaydi; yopilgach qayta ochiladi', async () => {
    const o = await order(1, 'damaged');
    await service.openFromBot(COMPANY, o.id);
    const [c] = await all();
    await expect(service.resolve(c.id, { resolution: 'unfounded' }, user)).rejects.toThrow();
    const done = await service.resolve(c.id, { resolution: 'apology', note: 'Uzr so‘raldi' }, user);
    expect(done.status).toBe('resolved');
    expect(done.owner?.id).toBe(admin.id);
    const again = await service.reopen(c.id, 'Mijoz yana qo‘ng‘iroq qildi', user);
    expect(again.status).toBe('open');
    expect(again.log.map((e) => e.kind)).toEqual(['bot', 'resolved', 'reopened']);
  });

  it('natijalar: bitta 1–5 shkala (4–5 — rozi, 3 — o‘rtacha), o‘rtacha baho', async () => {
    const low = await order(2, 'price');
    await order(5);
    await order(4);
    await order(3);
    await service.openFromBot(COMPANY, low.id);
    const s = await service.stats({});
    expect(s.total).toBe(1);
    expect(s.reasons).toEqual([{ reason: 'price', count: 1 }]);
    expect(s.satisfaction).toMatchObject({ satisfied: 2, neutral: 1, dissatisfied: 1, rated: 4 });
    expect(s.satisfaction.byScore.find((r) => r.score === 4)?.count).toBe(1);
  });

  it('qo‘ng‘iroqdagi baho (1–5) shkalaga kiradi', async () => {
    const o = await order(null);
    await call(o.id, CustomerSatisfaction.SATISFIED);
    await ds.query(`UPDATE customer_follow_ups SET rating = 4 WHERE order_id = $1`, [o.id]);
    const s = await service.stats({});
    expect(s.satisfaction.byScore.find((r) => r.score === 4)?.count).toBe(1);
  });

  it('topshirishda e‘tiroz — shikoyat darhol, kutilayotgan sifat qo‘ng‘irog‘i bekor', async () => {
    const o = await order(null);
    await ds.getRepository(CustomerFollowUp).save(
      ds.getRepository(CustomerFollowUp).create({
        companyId: COMPANY,
        customerId: customer.id,
        orderId: o.id,
        kind: FollowUpKind.QUALITY,
        status: CustomerFollowUpStatus.PENDING,
        scheduledAt: new Date(),
      }),
    );
    await service.openFromStaff(
      { orderId: o.id, kind: 'handover', reason: 'stain', note: null, itemIds: [] },
      user,
    );
    const [c] = await all();
    expect(c).toMatchObject({ fromStaff: true, reason: 'stain', handoverSaidOk: false });
    expect(deliver).toHaveBeenCalledTimes(1);
    const f = await ds.getRepository(CustomerFollowUp).findOneByOrFail({ orderId: o.id });
    expect(f.status).toBe(CustomerFollowUpStatus.CANCELLED);
    expect(await service.hasOpen(COMPANY, o.id)).toBe(true);
  });

  it('«Hammasi joyida» hech narsani yopmaydi; keyin past baho — «yashirilgan» belgisi', async () => {
    const o = await order(2, 'late');
    await service.handoverOk(o.id, user);
    expect(await all()).toHaveLength(0);
    await service.openFromBot(COMPANY, o.id);
    const [c] = await all();
    expect(c.handoverSaidOk).toBe(true);
  });

  it('qo‘lda qayd — faqat ofis; haydovchi faqat o‘z buyurtmasida', async () => {
    const o = await order(null);
    const driver = { userId: admin.id, companyId: COMPANY, role: UserRole.DRIVER } as never;
    await expect(
      service.openFromStaff(
        { orderId: o.id, kind: 'manual', reason: 'late', note: null, itemIds: [] },
        driver,
      ),
    ).rejects.toThrow();
    await expect(
      service.openFromStaff(
        { orderId: o.id, kind: 'handover', reason: 'late', note: null, itemIds: [] },
        driver,
      ),
    ).rejects.toThrow('Bu buyurtma sizda emas');
  });

  it('mamnunlik: botda past baho + qo‘ng‘iroqda «norozi» — BIR mijoz; faqat qo‘ng‘iroqdagi «rozi» ham sanaladi', async () => {
    const low = await order(2, 'stain');
    await call(low.id, CustomerSatisfaction.DISSATISFIED);
    const quiet = await order(null);
    await call(quiet.id, CustomerSatisfaction.SATISFIED);
    const gone = await order(null);
    await call(gone.id, null); // javob bermadi
    const s = await service.stats({});
    expect(s.satisfaction.dissatisfied).toBe(1);
    expect(s.satisfaction.satisfied).toBe(1);
    expect(s.satisfaction.rated).toBe(2);
    expect(s.satisfaction.unreachable).toBe(1);
  });

  it('«Shikoyat qilish» — ochiq bot shikoyatiga YANGI baho qo‘shiladi (navbat takrori emas)', async () => {
    const o = await order(2, 'late');
    await service.openFromBot(COMPANY, o.id);
    await service.openFromBot(COMPANY, o.id); // navbat qayta urdi — takror yo'q
    expect((await all())[0].log).toHaveLength(1);
    await ds.query(
      `UPDATE orders SET customer_rated_at = now() + interval '1 minute', customer_rating = 1,
              customer_rating_reason = 'stain' WHERE id = $1`,
      [o.id],
    );
    await service.openFromBot(COMPANY, o.id);
    const [c] = await all();
    expect(c.log.map((e) => e.kind)).toEqual(['bot', 'bot']);
    expect(c.reason).toBe('stain');
  });

  it('topshirishdagi e‘tiroz faqat topshirilgan buyurtmada', async () => {
    const o = await order(null);
    await ds.query(`UPDATE orders SET status = 'ready_for_delivery' WHERE id = $1`, [o.id]);
    await expect(
      service.openFromStaff(
        { orderId: o.id, kind: 'handover', reason: 'late', note: null, itemIds: [] },
        user,
      ),
    ).rejects.toThrow('topshirilmagan');
  });
});
