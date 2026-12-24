import { join } from 'path';
import { DataSource } from 'typeorm';
import type { TenantService } from '../../common/services/tenant.service';
import { BonusLot } from '../../entities/bonus-lot.entity';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { BonusListsService } from './bonus-lists.service';
import { BonusService } from './bonus.service';
import { BonusSweepService } from './bonus-sweep.service';
import type { NotificationsService } from '../notifications/notifications.service';
import { reclaimCashback } from './cashback-reclaim';
import { releaseOrderBonus, settleOrderBonus } from './order-bonus';

/**
 * Bonus bazada: bir martalik sovg'a ikki marta tushmasligi, dastur o'chiq
 * bo'lsa sovg'a yo'qligi, balans va kassaga tegmaslik.
 * Qoida — `docs/agents/orders/bonus.md`.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_bonus`,
};
const COMPANY = '77777777-1111-4777-8777-777777777777';
let ds: DataSource;
let service: BonusService;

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
  const tenant = {
    requireCompanyId: () => COMPANY,
  } as unknown as TenantService;
  service = new BonusService(
    ds.getRepository(BonusLot),
    ds.getRepository(Company),
    ds.getRepository(Customer),
    tenant,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

let orderSeq = 1;
async function order(customerId: string, extra: Partial<Order> = {}) {
  const repo = ds.getRepository(Order);
  return repo.save(
    repo.create({
      companyId: COMPANY,
      orderNumber: orderSeq++,
      customerId,
      status: 'pending',
      subtotalAmount: '100000.00',
      totalAmount: '100000.00',
      paidAmount: '0.00',
      ...extra,
    } as Partial<Order>),
  );
}

const settle = (o: Order, total: number, over: Partial<Order> = {}) =>
  ds.transaction((m) =>
    settleOrderBonus(m, { ...o, bonusOptOut: false, ...over }, total),
  );

/** Qo'lda bonus (xodim sovg'asi bonus ko'rinishida — `CustomerGiftsService`). */
async function grantManual(
  customerId: string,
  amount: number,
  note: string,
  _actorId: string,
) {
  await service.grant(ds.manager, {
    companyId: COMPANY,
    customerId,
    kind: 'manual',
    amount,
    validMonths: 12,
    note,
  });
  return service.viewFor(COMPANY, customerId);
}

const deliver = jest.fn().mockResolvedValue(undefined);
const notifications = { deliver } as unknown as NotificationsService;

async function customer(phone: string) {
  const repo = ds.getRepository(Customer);
  return repo.save(
    repo.create({ companyId: COMPANY, fullName: phone, phoneNumber: phone }),
  );
}

describe('bonus (Postgres)', () => {
  it('dastur o‘chiq — Kabinet sovg‘asi tushmaydi', async () => {
    const c = await customer('+998900000001');
    await service.grantKabinetGift(COMPANY, c.id);
    expect((await service.viewFor(COMPANY, c.id)).available).toBe(0);
  });

  it('Kabinet sovg‘asi bir marta; qo‘lda berilgani qo‘shiladi; kassaga yozuv yo‘q', async () => {
    await service.updateProgram({
      enabled: true,
      cashbackPercent: 3,
      maxPayPercent: 30,
      validMonths: 12,
      kabinetGift: 20_000,
      birthdayGift: 10_000,
    });
    const c = await customer('+998900000002');
    await service.grantKabinetGift(COMPANY, c.id);
    await service.grantKabinetGift(COMPANY, c.id);
    const view = await grantManual(
      c.id,
      10_000,
      'Kechikkan buyurtma uchun',
      '11111111-1111-4111-8111-111111111111',
    );
    expect(view.available).toBe(30_000);
    expect(view.history.map((h) => h.kind).sort()).toEqual([
      'kabinet',
      'manual',
    ]);
    expect(view.history.find((h) => h.kind === 'manual')?.note).toBe(
      'Kechikkan buyurtma uchun',
    );

    const ledger = await ds.query(
      `SELECT COUNT(*)::int AS n FROM ledger_entries WHERE company_id = $1`,
      [COMPANY],
    );
    expect(ledger[0].n).toBe(0);

    const s = await service.summary();
    expect(s.outstanding).toBe(30_000);
    expect(s.customers).toBe(1);
  });

  it('muddati o‘tgan lot balansga kirmaydi va «yondi» deb ko‘rinadi', async () => {
    const c = await customer('+998900000003');
    await service.grant(ds.manager, {
      companyId: COMPANY,
      customerId: c.id,
      kind: 'manual',
      amount: 5_000,
      validMonths: 1,
      now: new Date('2025-01-01T00:00:00Z'),
    });
    const view = await service.viewFor(COMPANY, c.id);
    expect(view.available).toBe(0);
    expect(view.history[0].burned).toBe(5_000);
  });

  it('to‘lovda: 30% chegarasi, eng tez yonadigan lotdan; qayta hisoblashda ikki marta olinmaydi', async () => {
    const c = await customer('+998900000010');
    await grantManual(
      c.id,
      10_000,
      'Birinchi',
      '11111111-1111-4111-8111-111111111111',
    );
    await grantManual(
      c.id,
      30_000,
      'Ikkinchi',
      '11111111-1111-4111-8111-111111111111',
    );
    const o = await order(c.id);
    expect(await settle(o, 100_000)).toBe(30_000);
    expect(await settle(o, 100_000)).toBe(30_000);
    expect((await service.viewFor(COMPANY, c.id)).available).toBe(10_000);
    // Ikkinchi buyurtma qolganini oladi — bitta bonus ikki joyda emas.
    const o2 = await order(c.id);
    expect(await settle(o2, 100_000)).toBe(10_000);
    expect((await service.viewFor(COMPANY, c.id)).available).toBe(0);
    // Birinchi buyurtma bekor — bonus qaytadi.
    await ds.transaction((m) => releaseOrderBonus(m, o.id));
    expect((await service.viewFor(COMPANY, c.id)).available).toBe(30_000);
  });

  it('yakunlangan buyurtmada bonus qotadi; to‘langan qismdan oshmaydi; mijoz o‘chirsa — 0', async () => {
    const c = await customer('+998900000011');
    await grantManual(
      c.id,
      50_000,
      'Sovg‘a',
      '11111111-1111-4111-8111-111111111111',
    );
    const o = await order(c.id);
    expect(await settle(o, 100_000)).toBe(30_000);
    expect(
      await settle(o, 100_000, { status: 'completed' } as Partial<Order>),
    ).toBe(30_000);
    expect(
      await settle(o, 40_000, { status: 'completed' } as Partial<Order>),
    ).toBe(30_000);

    const paid = await order(c.id);
    expect(await settle(paid, 100_000, { paidAmount: '95000.00' })).toBe(5_000);
    expect(await settle(paid, 100_000, { bonusOptOut: true })).toBe(0);
  });

  it('Kabinet kaliti: o‘chirsa summa qaytadi, yoqsa yana ayriladi', async () => {
    const c = await customer('+998900000012');
    await grantManual(
      c.id,
      20_000,
      'Sovg‘a',
      '11111111-1111-4111-8111-111111111111',
    );
    const o = await order(c.id, { totalAmount: '100000.00' });
    expect(
      await service.setOrderBonusUse(COMPANY, c.id, o.orderNumber, true),
    ).toEqual({ amount: 20_000, optOut: false });
    let row = await ds.getRepository(Order).findOneByOrFail({ id: o.id });
    expect(Number(row.totalAmount)).toBe(80_000);
    expect(
      await service.setOrderBonusUse(COMPANY, c.id, o.orderNumber, false),
    ).toEqual({ amount: 0, optOut: true });
    row = await ds.getRepository(Order).findOneByOrFail({ id: o.id });
    expect(Number(row.totalAmount)).toBe(100_000);
    expect((await service.viewFor(COMPANY, c.id)).available).toBe(20_000);
  });

  it('bonus o‘lchovdan keyin tushsa ham ochiq buyurtmaga darhol qo‘llanadi; o‘chirilgani va yopilgani tegilmaydi', async () => {
    // Dastur oldingi testda yoqilgan (30% chegara).
    const c = await customer('+998900000031');
    // Telefonda olingan, o'lchangan buyurtma — bonus hali yo'q.
    const open = await order(c.id, { totalAmount: '200000.00' });
    const optedOut = await order(c.id, {
      totalAmount: '100000.00',
      bonusOptOut: true,
    } as Partial<Order>);
    const done = await order(c.id, {
      totalAmount: '100000.00',
      status: 'completed',
    });
    // Keyin Kabinetga kirdi — sovg'a tushdi.
    await grantManual(c.id, 40_000, '', '11111111-1111-4111-8111-111111111111');
    const read = (id: string) =>
      ds.getRepository(Order).findOneByOrFail({ id });
    const o = await read(open.id);
    expect(Number(o.bonusAmount)).toBe(40_000);
    expect(Number(o.totalAmount)).toBe(160_000);
    expect(Number((await read(optedOut.id)).totalAmount)).toBe(100_000);
    expect(Number((await read(done.id)).totalAmount)).toBe(100_000);
    expect((await service.viewFor(COMPANY, c.id)).available).toBe(0);
    // Qayta hisoblash ikki marta olmaydi.
    expect(await settle(o, 200_000)).toBe(40_000);
  });

  it('davriy: bekor qilingan buyurtma bonusi qaytadi, keshbek va tug‘ilgan kun bir marta', async () => {
    const sweep = new BonusSweepService(ds, notifications);
    const c = await customer('+998900000013');
    await grantManual(
      c.id,
      10_000,
      'Sovg‘a',
      '11111111-1111-4111-8111-111111111111',
    );
    const cancelled = await order(c.id);
    await settle(cancelled, 100_000);
    await ds
      .getRepository(Order)
      .update({ id: cancelled.id }, { status: 'cancelled' } as Partial<Order>);

    // Dastur yoqilishidan OLDIN yakunlangan — keshbek yo'q; keyin — 3%.
    const program = await service.program(COMPANY);
    const enabledAt = new Date(program.enabledAt!);
    await order(c.id, {
      status: 'completed',
      totalAmount: '50000.00',
      completedAt: new Date(enabledAt.getTime() - 60_000),
    } as Partial<Order>);
    const after = await order(c.id, {
      status: 'completed',
      totalAmount: '90000.00',
      paidAmount: '90000.00',
      completedAt: new Date(enabledAt.getTime() + 60_000),
    } as Partial<Order>);

    const now = new Date('2026-12-03T07:00:00Z');
    await ds.query(
      `UPDATE customers SET birth_date = '1990-12-03', birth_date_set_at = $2 WHERE id = $1`,
      [c.id, new Date('2026-01-01T00:00:00Z')],
    );
    const first = await sweep.sweep(now);
    expect(first.birthday).toBe(1);
    expect(await sweep.sweep(now)).toEqual({
      cashback: 0,
      birthday: 0,
      expiring: 0,
    });
    // Tug'ilgan kun bonusi — mijozga xabar bilan (bot + Kabinet).
    expect(deliver).toHaveBeenCalled();

    const view = await service.viewFor(COMPANY, c.id);
    const cashback = view.history.filter((h) => h.kind === 'cashback');
    expect(cashback).toHaveLength(1);
    expect(cashback[0].amount).toBe(2_700);
    expect(
      view.history.some((h) => h.kind === 'birthday' && h.amount === 10_000),
    ).toBe(true);
    // 10 000 (qaytgan) + 2 700 + 10 000
    expect(view.available).toBe(22_700);
    expect(view.spent).toEqual([]);
    expect(after.id).toBeTruthy();
  });

  it('tug‘ilgan kun: bir marta kiritiladi, yangi kiritilgan sanaga darhol sovg‘a yo‘q', async () => {
    const c = await customer('+998900000014');
    const now = new Date('2026-12-03T07:00:00Z');
    await service.setBirthDate(COMPANY, c.id, '1995-12-03', now);
    await expect(
      service.setBirthDate(COMPANY, c.id, '1995-01-01', now),
    ).rejects.toThrow('allaqachon');
    await expect(
      service.setBirthDate(COMPANY, c.id, '2030-01-01', now),
    ).rejects.toThrow();
    await new BonusSweepService(ds, notifications).sweep(now);
    expect(
      (await service.viewFor(COMPANY, c.id)).history.some(
        (h) => h.kind === 'birthday',
      ),
    ).toBe(false);
  });

  describe('pul xatolari (2026-12-24)', () => {
    const P = {
      enabled: true,
      cashbackPercent: 5,
      maxPayPercent: 30,
      validMonths: 12,
      kabinetGift: 0,
      birthdayGift: 0,
    };
    const T0 = new Date('2026-06-01T00:00:00Z');
    const NOW = new Date('2026-12-24T05:00:00Z');
    const later = (min: number) => new Date(NOW.getTime() + min * 60_000);
    const sweep = (now: Date) =>
      new BonusSweepService(ds, notifications).sweep(now);
    const available = async (id: string, now?: Date) =>
      (await service.viewFor(COMPANY, id, now)).available;
    const done = (customerId: string, extra: Partial<Order>) =>
      order(customerId, {
        status: 'completed',
        totalAmount: '1000000.00',
        completedAt: later(1),
        ...extra,
      } as Partial<Order>);

    it('keshbek faqat to‘langan puldan; qarz to‘langach farqidan, ikki marta emas', async () => {
      await service.updateProgram({ ...P, enabled: false }, T0);
      await service.updateProgram(P, NOW);
      const c = await customer('+998900000101');
      const o = await done(c.id, { paidAmount: '0.00' });
      await sweep(later(10));
      expect(await available(c.id, later(10))).toBe(0);
      const pay = (sum: number) =>
        ds.query(`UPDATE orders SET paid_amount = $2 WHERE id = $1`, [
          o.id,
          sum,
        ]);
      await pay(400_000);
      await sweep(later(20));
      expect(await available(c.id, later(20))).toBe(20_000);
      // Ortiqcha to'lov keshbekni oshirmaydi.
      await pay(1_200_000);
      await sweep(later(30));
      await sweep(later(40));
      expect(await available(c.id, later(40))).toBe(50_000);
    });

    it('pul qaytarilsa keshbek ham qaytadi; qayta to‘lansa yana yoziladi', async () => {
      await service.updateProgram(P, NOW); // 5%
      const c = await customer('+998900000107');
      const o = await done(c.id, { paidAmount: '1000000.00' });
      const pay = (sum: number) =>
        ds.query(`UPDATE orders SET paid_amount = $2 WHERE id = $1`, [
          o.id,
          sum,
        ]);
      const refund = (includeOld = true) =>
        ds.transaction((m) =>
          reclaimCashback(m, o.id, { now: later(11), includeOld }),
        );
      await sweep(later(10));
      expect(await available(c.id, later(12))).toBe(50_000);
      // Yarmi qaytarildi — keshbekning yarmi; ikkinchi marta olinmaydi.
      await pay(500_000);
      expect(await refund()).toBe(25_000);
      expect(await refund()).toBe(0);
      expect(await available(c.id, later(12))).toBe(25_000);
      const view = await service.viewFor(COMPANY, c.id, later(12));
      expect(view.history[0]).toMatchObject({
        amount: 50_000,
        reclaimed: 25_000,
        remaining: 25_000,
      });
      // To'liq qaytdi, keyin mijoz to'ladi, yana qaytdi, yana to'ladi.
      for (let i = 0; i < 2; i++) {
        await pay(0);
        // Kassirdan boshqa yo'l bilan kamaygani — davriy tekshiruvda.
        await sweep(later(20 + i * 20));
        expect(await available(c.id, later(90))).toBe(0);
        await pay(1_000_000);
        await sweep(later(30 + i * 20));
        expect(await available(c.id, later(90))).toBe(50_000);
      }
    });

    it('ishlatilgan keshbek olinmaydi; ochiq buyurtmadan bo‘shasa keyingi tekshiruvda qaytadi', async () => {
      const c = await customer('+998900000108');
      const o = await done(c.id, { paidAmount: '1000000.00' });
      await sweep(later(10));
      const open = await order(c.id);
      expect(await settle(open, 100_000)).toBe(30_000);
      await ds.query(`UPDATE orders SET paid_amount = 0 WHERE id = $1`, [o.id]);
      expect(await ds.transaction((m) => reclaimCashback(m, o.id))).toBe(
        20_000,
      );
      expect(await available(c.id, later(12))).toBe(0);
      // Qayta to'lasa ishlatilgan qismiga ikkinchi marta yozilmaydi.
      await ds.query(`UPDATE orders SET paid_amount = 1000000 WHERE id = $1`, [
        o.id,
      ]);
      await sweep(later(20));
      expect(await available(c.id, later(22))).toBe(20_000);
      await ds.query(`UPDATE orders SET paid_amount = 0 WHERE id = $1`, [o.id]);
      await ds.query(`UPDATE orders SET status = 'cancelled' WHERE id = $1`, [
        open.id,
      ]);
      await sweep(later(30));
      expect(await available(c.id, later(32))).toBe(0);
    });

    it('eski lot: kassir qaytarsa olinadi, qarzga yopilgani davriy tekshiruvda qoladi', async () => {
      const c = await customer('+998900000109');
      const o = await done(c.id, { paidAmount: '400000.00' });
      await service.grant(ds.manager, {
        companyId: COMPANY,
        customerId: c.id,
        kind: 'cashback',
        amount: 50_000,
        validMonths: 12,
        dedupeKey: `cashback:${o.id}`,
        orderId: o.id,
      });
      await sweep(later(10));
      expect(await available(c.id, later(12))).toBe(50_000);
      await ds.query(`UPDATE orders SET paid_amount = 0 WHERE id = $1`, [o.id]);
      expect(
        await ds.transaction((m) =>
          reclaimCashback(m, o.id, { includeOld: true }),
        ),
      ).toBe(50_000);
    });

    it('eski lot (`base_amount` bo‘sh) to‘liq yozilgan — ustiga qo‘shilmaydi', async () => {
      const c = await customer('+998900000102');
      const o = await done(c.id, { paidAmount: '1000000.00' });
      await service.grant(ds.manager, {
        companyId: COMPANY,
        customerId: c.id,
        kind: 'cashback',
        amount: 30_000,
        validMonths: 12,
        dedupeKey: `cashback:${o.id}`,
        orderId: o.id,
      });
      await sweep(later(10));
      expect(await available(c.id, later(10))).toBe(30_000);
    });

    it('foiz keyin yoqilsa oradagi eski buyurtmalarga keshbek yog‘ilmaydi', async () => {
      await service.updateProgram({ ...P, enabled: false }, T0);
      await service.updateProgram({ ...P, cashbackPercent: 0 }, T0);
      const c = await customer('+998900000103');
      await done(c.id, {
        paidAmount: '1000000.00',
        completedAt: new Date('2026-08-10T00:00:00Z'),
      });
      await service.updateProgram(P, NOW);
      await done(c.id, { totalAmount: '100000.00', paidAmount: '100000.00' });
      await sweep(later(10));
      expect(await available(c.id, later(10))).toBe(5_000);
      // Foizni o'zgartirish boshlanish kunini surmaydi.
      const since = (await service.program(COMPANY)).cashbackSince;
      await service.updateProgram({ ...P, cashbackPercent: 7 }, later(60));
      expect((await service.program(COMPANY)).cashbackSince).toBe(since);
      await service.updateProgram(P, NOW);
    });

    it('bir lotdan olgan ikki buyurtma: biri o‘chirildi, biri bekor — bonus to‘liq qaytadi', async () => {
      const c = await customer('+998900000104');
      await grantManual(c.id, 50_000, '', '');
      const a = await order(c.id);
      const b = await order(c.id);
      await settle(a, 50_000);
      await settle(b, 50_000);
      expect(await available(c.id)).toBe(20_000);
      await ds.getRepository(Order).delete({ id: a.id });
      await ds.query(`UPDATE orders SET status = 'cancelled' WHERE id = $1`, [
        b.id,
      ]);
      await sweep(new Date());
      expect(await available(c.id)).toBe(50_000);
    });

    it('dastur o‘chirilsa ochiq buyurtma o‘z bonusini saqlaydi, yangisi olmaydi', async () => {
      const c = await customer('+998900000105');
      const o = await order(c.id);
      await grantManual(c.id, 40_000, '', '');
      expect(await settle(o, 100_000)).toBe(30_000);
      await service.updateProgram({ ...P, enabled: false });
      expect(await settle(o, 100_000)).toBe(30_000);
      // Summa oshsa ham ustiga yangi bonus olinmaydi, kamaysa chegara ishlaydi.
      expect(await settle(o, 200_000)).toBe(30_000);
      expect(await settle(o, 50_000)).toBe(15_000);
      expect(await settle(await order(c.id), 100_000)).toBe(0);
      await service.updateProgram(P);
    });

    it('bonus yonishidan oldin ochilgan buyurtma uni o‘lchovdan keyin ham ishlatadi; keyin ochilgani — yo‘q', async () => {
      const c = await customer('+998900000106');
      await grantManual(c.id, 20_000, '', '');
      const before = await order(c.id);
      const after = await order(c.id);
      const at = (id: string, sql: string) =>
        ds.query(
          `UPDATE orders SET created_at = now() - ${sql} WHERE id = $1`,
          [id],
        );
      await at(before.id, `interval '5 days'`);
      await ds.query(
        `UPDATE bonus_lots SET expires_at = now() - interval '2 days' WHERE customer_id = $1`,
        [c.id],
      );
      await at(after.id, `interval '1 day'`);
      expect(await settle(after, 100_000)).toBe(0);
      expect(await settle(before, 100_000)).toBe(20_000);
    });
  });

  it('«Bonus» sahifasi: shu oy hisobi, mijozlar ro‘yxati va qidiruv', async () => {
    const OTHER = '77777777-2222-4777-8777-777777777777';
    await ds
      .getRepository(Company)
      .save(ds.getRepository(Company).create({ id: OTHER, name: 'Boshqa' }));
    const tenant = {
      requireCompanyId: () => OTHER,
    } as unknown as TenantService;
    const own = new BonusService(
      ds.getRepository(BonusLot),
      ds.getRepository(Company),
      ds.getRepository(Customer),
      tenant,
    );
    const lists = new BonusListsService(ds, tenant);
    // 1-dekabr 02:00 Toshkent = 30-noyabr 21:00 UTC — shu oyga kiradi.
    const NOW = new Date('2026-12-24T07:00:00Z');
    const people = ds.getRepository(Customer);
    const person = (fullName: string, phoneNumber: string) =>
      people.save(people.create({ companyId: OTHER, fullName, phoneNumber }));
    const lot = (
      customerId: string,
      kind: string,
      amount: number,
      remaining: number,
      createdAt: string,
      expiresAt: string,
    ) =>
      ds
        .query<{ id: string }[]>(
          `INSERT INTO bonus_lots (company_id, customer_id, kind, amount, remaining, created_at, expires_at)
           VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7) RETURNING id`,
          [OTHER, customerId, kind, amount, remaining, createdAt, expiresAt],
        )
        .then((r) => r[0].id);
    const a = await person('Dilnoza Karimova', '+998901234567');
    const b = await person('Sardor Rahimov', '+998935551212');
    const c = await person('Yongan Bonus', '+998935550000');
    await lot(
      a.id,
      'cashback',
      30_000,
      30_000,
      '2026-11-30T21:00:00Z',
      '2027-11-30T21:00:00Z',
    );
    await lot(
      a.id,
      'kabinet',
      20_000,
      12_000,
      '2026-01-05T07:00:00Z',
      '2027-01-05T07:00:00Z',
    );
    const bl = await lot(
      b.id,
      'manual',
      50_000,
      20_000,
      '2026-12-10T07:00:00Z',
      '2027-12-10T07:00:00Z',
    );
    await lot(
      c.id,
      'birthday',
      10_000,
      10_000,
      '2026-01-02T07:00:00Z',
      '2026-12-05T07:00:00Z',
    );
    const spend = async (
      status: string,
      amount: number,
      completedAt?: string,
    ) => {
      const o = await ds.getRepository(Order).save(
        ds.getRepository(Order).create({
          companyId: OTHER,
          orderNumber: orderSeq++,
          customerId: b.id,
          status,
          totalAmount: '100000.00',
          completedAt: completedAt ? new Date(completedAt) : null,
        } as Partial<Order>),
      );
      await ds.query(
        `INSERT INTO bonus_redemptions (company_id, customer_id, order_id, lot_id, amount)
         VALUES ($1, $2, $3, $4, $5)`,
        [OTHER, b.id, o.id, bl, amount],
      );
    };
    await spend('completed', 10_000, '2026-12-12T07:00:00Z');
    await spend('pending', 15_000);
    await spend('completed', 5_000, '2026-11-12T07:00:00Z');
    await spend('cancelled', 7_000);

    expect(await own.summary(NOW)).toEqual({
      outstanding: 62_000,
      customers: 2,
      grantedThisMonth: 80_000,
      grantedByKind: { cashback: 30_000, manual: 50_000 },
      spentThisMonth: { amount: 25_000, orders: 2 },
      burnedThisMonth: 10_000,
      expiringSoon: { amount: 12_000, customers: 1 },
    });

    const all = await lists.customers({ page: 1, limit: 1 }, NOW);
    expect(all.meta).toMatchObject({ total: 2, hasNextPage: true });
    expect(all.data[0]).toMatchObject({
      customerId: a.id,
      balance: 42_000,
      lastKind: 'cashback',
      nextExpiry: { amount: 12_000, at: '2027-01-05T07:00:00.000Z' },
    });
    const find = async (search: string) =>
      (await lists.customers({ search }, NOW)).data.map((r) => r.customerId);
    expect(await find('sardor')).toEqual([b.id]);
    expect(await find('90 123 45')).toEqual([a.id]);
    expect(await find('yongan')).toEqual([]);

    await ds.query(
      `INSERT INTO customer_gifts (company_id, customer_id, kind, reason, reward_type, reward_value, expires_at)
       VALUES ($1, $2, 'discount', 'late', 'percent', 20, $3), ($1, $2, 'bonus', 'loyal', 'amount', 50000, $3)`,
      [OTHER, b.id, '2027-01-24T07:00:00Z'],
    );
    const gifts = await lists.gifts({}, NOW);
    expect(gifts.meta.total).toBe(2);
    expect(gifts.data.map((g) => g.status).sort()).toEqual([
      'bonus',
      'waiting',
    ]);
    expect(
      (
        await new BonusListsService(ds, {
          requireCompanyId: () => COMPANY,
        } as unknown as TenantService).gifts({}, NOW)
      ).meta.total,
    ).toBe(0);
  });
});
