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
import { CustomerAppService } from '../customer-app/customer-app.service';
import { PromotionsAdminService } from './promotions-admin.service';
import { PromotionsService } from './promotions.service';
import { ReferralRewardsService } from './referral-rewards.service';
import {
  activeReferralProgram,
  applyReferralToOrder,
  recordReferralVisit,
  referralCodeFor,
} from './referral-rule';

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
    giftId: null,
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
  const usage = await service.usage(ds.manager, promotionId!, {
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
    return Object.fromEntries(after.map((r) => [r.promotion!.kind, r.wins]));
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

  it('natija: davr, yangi mijoz, manbalar, SMS’dan keyin, yutqazgan nomzod; tushum faqat ruxsat bilan', async () => {
    const now = new Date('2026-12-15T07:00:00Z');
    const inMonth = new Date('2026-12-10T07:00:00Z');
    const p = await promotion({ perCustomerLimit: null, code: 'QISH30' });
    const bonus = await promotion({
      name: 'Bot',
      kind: 'channel',
      code: null,
      channels: ['bot'],
      rewardType: 'amount',
      rewardValue: '10000',
      perCustomerLimit: null,
    });
    const fresh = await customer('+998901000201');
    const regular = await customer('+998901000202');
    // Doimiy mijozning oldingi buyurtmasi — u «yangi» emas.
    await order(regular.id, {
      status: OrderLifecycleStatus.COMPLETED,
      createdAt: new Date('2026-10-01T07:00:00Z'),
    } as Partial<Order>);
    const o1 = await order(fresh.id, {
      status: OrderLifecycleStatus.COMPLETED,
      totalAmount: '160000.00',
      promoDiscountAmount: '40000.00',
      createdAt: inMonth,
    } as Partial<Order>);
    const o2 = await order(regular.id, {
      totalAmount: '160000.00',
      promoDiscountAmount: '40000.00',
      createdAt: inMonth,
    } as Partial<Order>);
    // O'tgan oy — bu oyga kirmaydi.
    const third = await customer('+998901000203');
    const old = await order(third.id, {
      createdAt: new Date('2026-11-05T07:00:00Z'),
    } as Partial<Order>);
    const opRepo = ds.getRepository(OrderPromotion);
    const row = (
      orderId: string,
      customerId: string,
      promotionId: string,
      over: Partial<OrderPromotion> = {},
    ) =>
      opRepo.save(
        opRepo.create({
          companyId: COMPANY,
          orderId,
          customerId,
          promotionId,
          source: 'operator',
          createdAt: inMonth,
          ...over,
        }),
      );
    await row(o1.id, fresh.id, p.id, { source: 'bot' });
    await row(o1.id, fresh.id, bonus.id, { source: 'bot', wins: false });
    await row(o2.id, regular.id, p.id);
    await row(old.id, third.id, p.id, {
      createdAt: new Date('2026-11-05T07:00:00Z'),
    });
    // Doimiy mijozga QISH30 haqida SMS — 3 kun oldin.
    const [camp] = await ds.query<{ id: string }[]>(
      `INSERT INTO promo_sms_campaigns (company_id, promotion_id, status, audience)
       VALUES ($1, $2, 'sent', '{"kind":"all"}') RETURNING id`,
      [COMPANY, p.id],
    );
    await ds.query(
      `INSERT INTO promo_sms_deliveries (campaign_id, company_id, customer_id, status, submitted_at)
       VALUES ($1, $2, $3, 'delivered', $4)`,
      [camp.id, COMPANY, regular.id, new Date('2026-12-07T07:00:00Z')],
    );

    const r = await admin().report('thisMonth', true, now);
    expect(r.totals).toEqual({
      orders: 2,
      newCustomers: 1,
      discount: 80000,
      discountCompleted: 40000,
      revenue: 160000,
    });
    const code = r.rows.find((x) => x.promotionId === p.id)!;
    expect(code).toMatchObject({
      orders: 2,
      newCustomers: 1,
      sources: { operator: 1, bot: 1, app: 0, sms: 1 },
      lost: 0,
    });
    expect(r.rows.find((x) => x.promotionId === bonus.id)).toMatchObject({
      orders: 0,
      lost: 1,
    });
    // Operator — tushum yuborilmaydi.
    const blind = await admin().report('thisMonth', false, now);
    expect(blind.totals.revenue).toBeNull();
    expect(blind.rows.every((x) => x.revenue === null)).toBe(true);
    // O'tgan oy — faqat eski buyurtma.
    expect((await admin().report('lastMonth', true, now)).totals.orders).toBe(
      1,
    );
    // «Hammasi» — aksiya ochilgandan beri.
    expect((await admin().report('all', true, now)).totals.orders).toBe(3);

    // Aksiya sahifasidagi ro'yxat: faqat qo'llanganlar, yangisi tepada.
    const list = await admin().orders(p.id);
    expect(list.total).toBe(3);
    expect(list.orders[2].orderId).toBe(old.id);
    const byId = new Map(list.orders.map((x) => [x.orderId, x]));
    expect(byId.get(o1.id)).toMatchObject({
      source: 'bot',
      newCustomer: true,
      viaSms: false,
      discount: 40000,
      customerName: '+998901000201',
    });
    expect(byId.get(o2.id)).toMatchObject({ newCustomer: false, viaSms: true });
    // Yutqazgan nomzod ro'yxatga kirmaydi — u hisobotda `lost`.
    expect((await admin().orders(bonus.id)).total).toBe(0);
  });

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

  it('o‘tib ketgan tugash sanasi bilan yangi aksiya ochilmaydi', async () => {
    await expect(
      admin().create(
        {
          name: 'Kech',
          kind: 'code',
          code: 'KECH10',
          rewardType: 'percent',
          rewardValue: 10,
          endsAt: new Date(Date.now() - 86_400_000).toISOString(),
        },
        '00000000-0000-4000-8000-000000000001',
      ),
    ).rejects.toThrow('Tugash sanasi o‘tib ketgan');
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
    // «N kundan beri ishlatilmadi» ogohlantirishi shu sanadan.
    expect(paused.stats.lastUsedAt?.getTime()).toBe(o.createdAt.getTime());
  });
});

describe('hisob xatolari (2026-12-24)', () => {
  const ACTOR = '00000000-0000-4000-8000-000000000001';
  const admin = () =>
    new PromotionsAdminService(ds.getRepository(Promotion), {
      requireCompanyId: () => COMPANY,
    } as never);
  const referral = (over: Record<string, unknown> = {}) =>
    admin().create(
      {
        name: 'Do‘st tavsiyasi',
        kind: 'referral',
        rewardType: 'amount',
        rewardValue: 20000,
        referrerRewardAmount: 30000,
        ...over,
      } as never,
      ACTOR,
    );
  const apply = (o: Order, customerId: string, chatId: string) =>
    ds.transaction((m) =>
      applyReferralToOrder(
        m,
        { id: o.id, companyId: COMPANY, customerId },
        { chatIds: [chatId], source: 'bot' },
      ),
    );
  const sweep = () =>
    new ReferralRewardsService(ds, {
      deliver: () => Promise.resolve(),
    } as never).sweep();
  /** Do'st havola bilan kelib birinchi buyurtmasini berdi. */
  const friendOrder = async (code: string, phone: string) => {
    const c = await customer(phone);
    const invite = await recordReferralVisit(ds.manager, {
      companyId: COMPANY,
      code,
      chatId: phone,
    });
    const o = await order(c.id);
    return { invite, order: o, added: await apply(o, c.id, phone) };
  };

  beforeEach(async () => {
    await ds.query('DELETE FROM order_promotions');
    await ds.query('DELETE FROM referrals');
    await ds.query('DELETE FROM promotions');
  });

  it('«Do‘st tavsiyasi» jami limitda to‘xtaydi; taklif qilganning mukofoti limitni yemaydi va qoladi', async () => {
    const p = await referral({ totalLimit: 2 });
    const referrer = await customer('+998901000301');
    const code = await referralCodeFor(ds.manager, COMPANY, referrer.id);
    const first = await friendOrder(code, '+998901000302');
    expect(first.added).toEqual(['referral:friend']);
    await ds.query(`UPDATE orders SET status = 'completed' WHERE id = $1`, [
      first.order.id,
    ]);
    expect(await sweep()).toBe(1);
    // Kabinet: dastur to'xtasa ham ishlab topilgan mukofot ko'rinib turadi.
    const kabinet = () =>
      CustomerAppService.prototype.referral.call(
        {
          customerRepo: { manager: ds.manager },
          companyRepo: {
            findOne: () =>
              Promise.resolve({ telegramBotUsername: 'sinov_bot' }),
          },
        } as never,
        { companyId: COMPANY, customerId: referrer.id } as never,
      );
    expect(await kabinet()).toMatchObject({
      program: { referrerAmount: '30000.00' },
      reward: { amount: '30000.00' },
    });
    await admin().update(p.id, { isActive: false });
    expect(await kabinet()).toMatchObject({
      program: null,
      reward: { amount: '30000.00' },
    });
    await admin().update(p.id, { isActive: true });
    // Mukofot ishlatildi — limitda baribir bitta do'st.
    const own = await order(referrer.id);
    expect(await apply(own, referrer.id, 'x')).toEqual(['referral:reward']);
    expect(await admin().get(p.id)).toMatchObject({
      status: 'active',
      stats: { used: 1 },
    });

    expect((await friendOrder(code, '+998901000303')).added).toEqual([
      'referral:friend',
    ]);
    expect(await admin().get(p.id)).toMatchObject({
      status: 'limit_reached',
      stats: { used: 2 },
    });
    // Limit tugadi: bot va'da bermaydi, buyurtmaga ham qo'shilmaydi.
    expect(await activeReferralProgram(ds.manager, COMPANY)).toBeNull();
    expect(await friendOrder(code, '+998901000304')).toMatchObject({
      invite: null,
      added: [],
    });
  });

  it('oxirgi o‘ringa ikki do‘st bir paytda — faqat bittasi oladi', async () => {
    await referral({ totalLimit: 1 });
    const referrer = await customer('+998901000311');
    const code = await referralCodeFor(ds.manager, COMPANY, referrer.id);
    const pair = await Promise.all(
      ['+998901000312', '+998901000313'].map(async (phone) => {
        const c = await customer(phone);
        await recordReferralVisit(ds.manager, {
          companyId: COMPANY,
          code,
          chatId: phone,
        });
        return { c, phone, o: await order(c.id) };
      }),
    );
    const added = await Promise.all(
      pair.map(({ c, phone, o }) => apply(o, c.id, phone)),
    );
    expect(added.flat()).toEqual(['referral:friend']);
  });

  it('muddati tugagan «Do‘st tavsiyasi» yangisini to‘smaydi, faoli to‘sadi', async () => {
    const old = await referral();
    await expect(referral({ name: 'Ikkinchi' })).rejects.toThrow(
      'allaqachon faol',
    );
    await ds.query(
      `UPDATE promotions SET ends_at = now() - interval '1 day' WHERE id = $1`,
      [old.id],
    );
    await referral({ name: 'Yangi' });
    // Eskisini uzaytirish — endi u ikkinchi bo'lardi.
    await expect(admin().update(old.id, { endsAt: null })).rejects.toThrow(
      '«Yangi» allaqachon faol',
    );
  });

  it('do‘st buyurtma bergach mukofot summasi va kuni qulflanadi', async () => {
    const p = await referral();
    const referrer = await customer('+998901000321');
    const code = await referralCodeFor(ds.manager, COMPANY, referrer.id);
    await admin().update(p.id, { referrerRewardAmount: 35000 });
    await friendOrder(code, '+998901000322');
    for (const dto of [
      { referrerRewardAmount: 5000 },
      { referrerValidDays: 7 },
    ]) {
      await expect(admin().update(p.id, dto)).rejects.toThrow(
        'o‘zgartirib bo‘lmaydi',
      );
    }
    // O'zgarmagan qiymat bilan saqlash — ruxsat.
    await admin().update(p.id, {
      name: 'Tavsiya',
      referrerRewardAmount: 35000,
      referrerValidDays: 90,
    });
  });

  it('taklif qilganning mukofoti «olib kelgan» buyurtma emas; Telegram’siz ham xabar ketadi', async () => {
    const p = await referral({});
    const referrer = await customer('+998901000341');
    const code = await referralCodeFor(ds.manager, COMPANY, referrer.id);
    const first = await friendOrder(code, '+998901000342');
    await ds.query(
      `UPDATE orders SET status = 'completed', promo_discount_amount = 20000 WHERE id = $1`,
      [first.order.id],
    );
    const deliver = jest.fn().mockResolvedValue(undefined);
    await new ReferralRewardsService(ds, { deliver } as never).sweep();
    const [, , outbound] = deliver.mock.calls[0] as [
      string,
      unknown[],
      { to: string; meta: { feed: { customerId: string } } }[],
    ];
    expect(outbound).toHaveLength(1);
    expect(outbound[0].to).toBe('');
    expect(outbound[0].meta.feed.customerId).toBe(referrer.id);

    const own = await order(referrer.id, {
      promoDiscountAmount: '30000.00',
    } as Partial<Order>);
    expect(await apply(own, referrer.id, 'x')).toEqual(['referral:reward']);
    const row = (await admin().report('all', true)).rows[0];
    expect(row).toMatchObject({
      promotionId: p.id,
      orders: 1,
      newCustomers: 1,
      discount: 50000,
      rewards: 1,
      lost: 0,
      sources: { operator: 0, bot: 1, app: 0, sms: 0 },
    });
    expect((await admin().get(p.id)).stats.orders).toBe(1);
    const list = (await admin().orders(p.id)).orders;
    expect(list.map((o) => o.referrerReward).sort()).toEqual([false, true]);
  });

  it('do‘st buyurtmasi o‘chirilsa taklif qaytadan kutadi', async () => {
    await referral({});
    const referrer = await customer('+998901000343');
    const code = await referralCodeFor(ds.manager, COMPANY, referrer.id);
    const first = await friendOrder(code, '+998901000344');
    await ds.query(`DELETE FROM orders WHERE id = $1`, [first.order.id]);
    await sweep();
    const [r] = await ds.query<{ status: string }[]>(
      `SELECT status FROM referrals WHERE referrer_id = $1`,
      [referrer.id],
    );
    expect(r.status).toBe('visited');
  });

  it('eng kam summaga yetmagan buyurtma «boshqasi kattaroq» deb sanalmaydi', async () => {
    const p = await promotion({ minOrderAmount: '500000' });
    const c = await customer('+998901000345');
    const o = await order(c.id);
    await ds.query(
      `INSERT INTO order_promotions (company_id, order_id, promotion_id, customer_id, source, wins)
       VALUES ($1, $2, $3, $4, 'operator', false)`,
      [COMPANY, o.id, p.id, c.id],
    );
    expect((await admin().report('all', true)).rows[0]).toMatchObject({
      orders: 0,
      lost: 0,
      belowMin: 1,
    });
  });

  it('oylik jamiga xodim sovg‘asi kirmaydi; yopilgan buyurtmalardagi chegirma alohida', async () => {
    const p = await promotion({ perCustomerLimit: null });
    const add = async (phone: string, status: string, giftId?: string) => {
      const c = await customer(phone);
      const o = await order(c.id, {
        status,
        totalAmount: '180000.00',
        promoDiscountAmount: '20000.00',
      } as Partial<Order>);
      await ds.query(
        `INSERT INTO order_promotions (company_id, order_id, promotion_id, gift_id, customer_id, source, wins)
         VALUES ($1, $2, $3, $4, $5, 'operator', true)`,
        [COMPANY, o.id, giftId ? null : p.id, giftId ?? null, c.id],
      );
    };
    await add('+998901000331', 'completed');
    await add('+998901000332', 'pending');
    const guest = await customer('+998901000333');
    const [gift] = await ds.query<{ id: string }[]>(
      `INSERT INTO customer_gifts (company_id, customer_id, kind, reason, reward_type, reward_value, expires_at)
       VALUES ($1, $2, 'discount', 'unhappy', 'amount', 50000, now() + interval '30 days') RETURNING id`,
      [COMPANY, guest.id],
    );
    await add('+998901000334', 'completed', gift.id);
    const r = await admin().report('all', true);
    const want = {
      orders: 2,
      discount: 40000,
      discountCompleted: 20000,
      revenue: 180000,
    };
    expect(r.totals).toMatchObject(want);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({ promotionId: p.id, ...want });
  });

  it('bir xil kod bir paytda ikki marta — ikkinchisi tushunarli javob oladi', async () => {
    const make = () =>
      admin().create(
        {
          name: 'Bir',
          kind: 'code',
          code: 'BIR10',
          rewardType: 'percent',
          rewardValue: 10,
        },
        ACTOR,
      );
    const res = await Promise.allSettled([make(), make()]);
    const failed = res.filter((x) => x.status === 'rejected');
    expect(failed).toHaveLength(1);
    expect(String(failed[0].reason)).toContain('Bu kod boshqa aksiyada band');
  });
});
