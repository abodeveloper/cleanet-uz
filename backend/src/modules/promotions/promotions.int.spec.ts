import { join } from 'path';
import { DataSource } from 'typeorm';
import { OrderLifecycleStatus } from '../../common/enums';
import { computeOrderTotals } from '../../common/utils/order-pricing.util';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { OrderPromotion } from '../../entities/order-promotion.entity';
import { Promotion } from '../../entities/promotion.entity';
import {
  freezePromoForSplit,
  loadOrderPromoRows,
  markPromoWinner,
  pickPromoCandidate,
  toPromoRule,
} from './order-promo-rule';
import { PromotionsAdminService } from './promotions-admin.service';
import { PromotionsService } from './promotions.service';

/**
 * Aksiya bazada: limit poygasi (`FOR UPDATE`), bekor qilingan buyurtma limitni
 * bo'shatishi, bo'linmada qotirish. Qoida — `docs/agents/orders/promotions.md`.
 */
/** Buyurtmaning birinchi (yagona) nomzodi qoidasi yoki null. */
async function loadOrderPromoRule(
  manager: DataSource['manager'],
  orderId: string,
) {
  const [row] = await loadOrderPromoRows(manager, orderId);
  return row ? toPromoRule(row) : null;
}

const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_promotions`,
};
const COMPANY = '88888888-1111-4888-8888-888888888888';
let ds: DataSource;
const service = new PromotionsService();
let orderSeq = 1;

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
});

afterAll(async () => {
  await ds?.destroy();
});

async function customer(phone: string) {
  const repo = ds.getRepository(Customer);
  return repo.save(
    repo.create({ companyId: COMPANY, fullName: phone, phoneNumber: phone }),
  );
}

async function order(customerId: string, extra: Partial<Order> = {}) {
  const repo = ds.getRepository(Order);
  return repo.save(
    repo.create({
      companyId: COMPANY,
      orderNumber: orderSeq++,
      customerId,
      status: OrderLifecycleStatus.PENDING,
      subtotalAmount: '200000.00',
      totalAmount: '200000.00',
      paidAmount: '0.00',
      ...extra,
    } as Partial<Order>),
  );
}

async function promotion(over: Partial<Promotion> = {}) {
  const repo = ds.getRepository(Promotion);
  return repo.save(
    repo.create({
      companyId: COMPANY,
      name: 'Bahor',
      kind: 'code',
      code: 'BAHOR20',
      rewardType: 'percent',
      rewardValue: '20',
      perCustomerLimit: 1,
      ...over,
    }),
  );
}

const attach = (orderId: string, code: string) =>
  ds.transaction((m) =>
    service.attachByCode(m, {
      companyId: COMPANY,
      orderId,
      code,
      source: 'operator',
      actorId: null,
    }),
  );

beforeEach(async () => {
  await ds.query('DELETE FROM order_promotions');
  await ds.query('DELETE FROM promotions');
});

it('kod katta-kichik harfsiz topiladi, summa narx hisobiga tushadi', async () => {
  await promotion();
  const c = await customer('+998901000001');
  const o = await order(c.id);
  expect(await attach(o.id, ' bahor20 ')).toEqual({
    ok: true,
    promotionId: expect.any(String),
  });
  const rule = await loadOrderPromoRule(ds.manager, o.id);
  expect(computeOrderTotals(200_000, {}, rule).promoDeduction).toBe(40_000);
});

it('bitta buyurtmada bitta aksiya; mijozga bir marta', async () => {
  await promotion();
  const c = await customer('+998901000002');
  const o1 = await order(c.id);
  const o2 = await order(c.id);
  expect((await attach(o1.id, 'BAHOR20')).ok).toBe(true);
  expect(await attach(o1.id, 'BAHOR20')).toEqual({
    ok: false,
    reason: 'already_applied',
  });
  expect(await attach(o2.id, 'BAHOR20')).toEqual({
    ok: false,
    reason: 'customer_limit',
  });
});

it("bekor qilingan buyurtma limitni bo'shatadi (bekor yo'liga ulanmasdan)", async () => {
  await promotion();
  const c = await customer('+998901000003');
  const o1 = await order(c.id);
  const o2 = await order(c.id);
  expect((await attach(o1.id, 'BAHOR20')).ok).toBe(true);
  await ds
    .getRepository(Order)
    .update({ id: o1.id }, { status: OrderLifecycleStatus.CANCELLED });
  expect((await attach(o2.id, 'BAHOR20')).ok).toBe(true);
});

it("olib tashlangan aksiya qayta bog'lanadi", async () => {
  await promotion();
  const c = await customer('+998901000004');
  const o = await order(c.id);
  expect((await attach(o.id, 'BAHOR20')).ok).toBe(true);
  await ds.transaction((m) =>
    service.remove(m, { companyId: COMPANY, orderId: o.id, actorId: null }),
  );
  expect(await loadOrderPromoRule(ds.manager, o.id)).toBeNull();
  expect((await attach(o.id, 'BAHOR20')).ok).toBe(true);
});

it("yopilgan buyurtmaga bog'lanmaydi", async () => {
  await promotion();
  const c = await customer('+998901000005');
  const o = await order(c.id, { status: OrderLifecycleStatus.COMPLETED });
  expect(await attach(o.id, 'BAHOR20')).toEqual({
    ok: false,
    reason: 'order_closed',
  });
});

it("jami limit poygasi: bir vaqtda 5 ta urinishdan faqat 2 tasi o'tadi", async () => {
  await promotion({ totalLimit: 2, perCustomerLimit: null });
  const orders = await Promise.all(
    [6, 7, 8, 9, 10].map(async (n) =>
      order((await customer(`+9989010000${n.toString().padStart(2, '0')}`)).id),
    ),
  );
  const results = await Promise.all(orders.map((o) => attach(o.id, 'BAHOR20')));
  expect(results.filter((r) => r.ok)).toHaveLength(2);
  expect(
    results.filter((r) => !r.ok && r.reason === 'limit_reached'),
  ).toHaveLength(3);
});

it("bo'linma: ulush qotiriladi, bola limitga kirmaydi", async () => {
  await promotion({ totalLimit: 1, perCustomerLimit: null });
  const c = await customer('+998901000011');
  const parent = await order(c.id, {
    promoDiscountAmount: '40000.00',
  });
  expect((await attach(parent.id, 'BAHOR20')).ok).toBe(true);
  const child = await order(c.id, {
    parentOrderId: parent.id,
  });
  await ds.transaction((m) =>
    freezePromoForSplit(
      m,
      {
        id: parent.id,
        companyId: COMPANY,
        subtotalAmount: '200000.00',
        promoDiscountAmount: '40000.00',
      },
      child.id,
      0.25,
    ),
  );
  const parentRule = await loadOrderPromoRule(ds.manager, parent.id);
  const childRule = await loadOrderPromoRule(ds.manager, child.id);
  expect(parentRule?.fixedAmount).toBe(30_000);
  expect(childRule?.fixedAmount).toBe(10_000);
  // Bola qatori limitni yemaydi: ota + bola = 2 qator, ishlatilish esa 1.
  const { promotionId } = await ds
    .getRepository(OrderPromotion)
    .findOneOrFail({ where: { orderId: parent.id } });
  const usage = await service.usage(ds.manager, promotionId, {
    id: '00000000-0000-4000-8000-000000000000',
    companyId: COMPANY,
    customerId: null,
  });
  expect(usage.total).toBe(1);
});

it('kod va kanal bonusi: o‘lchanmaguncha ikkalasi band, o‘lchangach faqat kattasi', async () => {
  await promotion({ perCustomerLimit: null });
  await promotion({
    name: 'Bot',
    kind: 'channel',
    code: null,
    channels: ['bot'],
    rewardType: 'amount',
    rewardValue: '50000',
    perCustomerLimit: null,
  });
  const c = await customer('+998901000077');
  const o = await order(c.id, { subtotalAmount: '0.00', totalAmount: '0.00' });
  expect((await attach(o.id, 'BAHOR20')).ok).toBe(true);
  const bonus = await ds.transaction((m) =>
    service.attachChannelBonus(m, {
      companyId: COMPANY,
      orderId: o.id,
      via: 'bot',
    }),
  );
  expect(bonus).toBeTruthy();
  // Ikkinchi kod qo'shilmaydi (kod — bitta), bonus esa qayta qo'shilmaydi.
  expect(await attach(o.id, 'BAHOR20')).toEqual({
    ok: false,
    reason: 'already_applied',
  });

  const wins = async (subtotal: number) => {
    const rows = await loadOrderPromoRows(ds.manager, o.id);
    const best = pickPromoCandidate(subtotal, rows);
    await markPromoWinner(ds.manager, subtotal, rows, best?.row.id ?? null);
    const after = await loadOrderPromoRows(ds.manager, o.id);
    return Object.fromEntries(after.map((r) => [r.promotion.kind, r.wins]));
  };
  expect(await wins(0)).toEqual({ code: true, channel: true });
  // 200 000: kod 40 000 < bonus 50 000.
  expect(await wins(200_000)).toEqual({ code: false, channel: true });
  // 400 000: kod 80 000 > bonus 50 000.
  expect(await wins(400_000)).toEqual({ code: true, channel: false });
});

describe('«Aksiyalar» sahifasi (PromotionsAdminService)', () => {
  const admin = () =>
    new PromotionsAdminService(ds.getRepository(Promotion), {
      requireCompanyId: () => COMPANY,
    } as never);

  it('kod katta harfga keltiriladi va band kod rad etiladi', async () => {
    const created = await admin().create(
      {
        name: 'Yoz',
        kind: 'code',
        code: 'yoz10',
        rewardType: 'percent',
        rewardValue: 10,
      },
      '00000000-0000-4000-8000-000000000001',
    );
    expect(created.code).toBe('YOZ10');
    expect(created.perCustomerLimit).toBe(1);
    await expect(
      admin().create(
        {
          name: 'Boshqa',
          kind: 'code',
          code: 'YOZ10',
          rewardType: 'amount',
          rewardValue: 5000,
        },
        '00000000-0000-4000-8000-000000000001',
      ),
    ).rejects.toThrow('Bu kod boshqa aksiyada band');
  });

  it('ishlatilgandan keyin chegirma qulflanadi, nom va to‘xtatish ochiq', async () => {
    const p = await promotion();
    const c = await customer('+998901000021');
    const o = await order(c.id, { promoDiscountAmount: '40000.00' });
    expect((await attach(o.id, 'BAHOR20')).ok).toBe(true);
    await expect(admin().update(p.id, { rewardValue: 30 })).rejects.toThrow(
      'kod va chegirmani o‘zgartirib bo‘lmaydi',
    );
    const paused = await admin().update(p.id, {
      name: 'Bahor (to‘xtatildi)',
      isActive: false,
    });
    expect(paused).toMatchObject({
      status: 'paused',
      stats: { orders: 1, completed: 0, discountGiven: 40000 },
    });
  });
});
