import { customerPerks } from './customer-perks';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import type { TenantService } from '../../common/services/tenant.service';
import { BonusLot } from '../../entities/bonus-lot.entity';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { OrderPromotion } from '../../entities/order-promotion.entity';
import type { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import type { NotificationsService } from '../notifications/notifications.service';
import {
  loadOrderPromoRows,
  toPromoRule,
} from '../promotions/order-promo-rule';
import { PromotionsService } from '../promotions/promotions.service';
import { BonusService } from './bonus.service';
import { CustomerGiftsService } from './customer-gifts.service';
import { customerQrCode, QR_STEP_MS } from './customer-qr';
import {
  applyGiftToOrder,
  autoGiftOfOrder,
  availableGifts,
  moveGiftToOpenOrder,
} from './order-gift';

/**
 * Xodim sovg'asi bazada: keyingi buyurtmaga bir marta qo'shiladi, bekor
 * qilingan buyurtma qaytaradi, qaytarib olish va chegaralar, rahbarga
 * xabar. Qoida — `docs/agents/orders/bonus.md`.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_gifts`,
};
const COMPANY = '77777777-2222-4777-8777-777777777777';
const OWNER = '11111111-1111-4111-8111-111111111111';
const OPERATOR = '22222222-2222-4222-8222-222222222222';
const operator = { userId: OPERATOR, role: UserRole.OPERATOR } as AuthUser;
const owner = { userId: OWNER, role: UserRole.COMPANY_ADMIN } as AuthUser;

let ds: DataSource;
let bonus: BonusService;
let gifts: CustomerGiftsService;
const deliver = jest.fn().mockResolvedValue(undefined);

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
  bonus = new BonusService(
    ds.getRepository(BonusLot),
    ds.getRepository(Company),
    ds.getRepository(Customer),
    tenant,
  );
  gifts = new CustomerGiftsService(
    ds,
    tenant,
    bonus,
    { deliver } as unknown as NotificationsService,
    {
      byRole: () => Promise.resolve([OWNER]),
      actorById: () =>
        Promise.resolve({ name: 'Ali', role: 'operator', phone: null }),
    } as unknown as NotificationRecipientsService,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

beforeEach(() => deliver.mockClear());

let seq = 1;
async function customer(chat: string | null = null) {
  const repo = ds.getRepository(Customer);
  return repo.save(
    repo.create({
      companyId: COMPANY,
      fullName: `Mijoz ${seq}`,
      phoneNumber: `+99890100${String(seq++).padStart(4, '0')}`,
      telegramChatId: chat,
    }),
  );
}
async function order(customerId: string, extra: Partial<Order> = {}) {
  const repo = ds.getRepository(Order);
  return repo.save(
    repo.create({
      companyId: COMPANY,
      orderNumber: seq++,
      customerId,
      status: 'pending',
      subtotalAmount: '200000.00',
      totalAmount: '200000.00',
      paidAmount: '0.00',
      ...extra,
    } as Partial<Order>),
  );
}
const attach = (o: Order) =>
  ds.transaction((m) => applyGiftToOrder(m, o, 'operator'));

describe('mijozga sovg‘a (Postgres)', () => {
  it('chegirma keyingi buyurtmaga BIR marta; mijozga va rahbarga xabar', async () => {
    const c = await customer('555');
    const view = await gifts.give(
      c.id,
      {
        kind: 'discount',
        reason: 'late',
        rewardType: 'percent',
        value: 20,
        validDays: 30,
        note: 'Ikki kun kechikdi',
      },
      operator,
    );
    expect(view.gifts).toHaveLength(1);
    expect(view.gifts[0]).toMatchObject({
      status: 'waiting',
      rewardValue: 20,
      note: 'Ikki kun kechikdi',
      notified: { telegram: true, app: true },
    });
    const [, inApp, outbound] = deliver.mock.calls[0];
    expect(inApp.map((n: { recipientId: string }) => n.recipientId)).toEqual([
      OWNER,
    ]);
    expect(inApp[0].data.msg).toBe('customer_gift_given');
    // Mijozga ichki sabab va izoh AYTILMAYDI — faqat uzr ohangi.
    expect(outbound[0].text).toContain('uzr');
    expect(outbound[0].text).not.toContain('kechikdi');

    const o = await order(c.id);
    expect(await attach(o)).toEqual(['gift']);
    expect(await attach(o)).toEqual([]);
    const rows = await loadOrderPromoRows(ds.manager, o.id);
    expect(toPromoRule(rows[0])).toMatchObject({
      rewardType: 'percent',
      rewardValue: 20,
    });
    // Band — ikkinchi buyurtmaga tushmaydi.
    const o2 = await order(c.id);
    expect(await attach(o2)).toEqual([]);
    // Birinchisi bekor — sovg'a qaytadi.
    await ds
      .getRepository(Order)
      .update({ id: o.id }, { status: 'cancelled' } as Partial<Order>);
    expect(await availableGifts(ds.manager, COMPANY, c.id)).toHaveLength(1);
  });

  it('rahbarning o‘zi bersa — rahbarga xabar yo‘q; xabarsiz berish mumkin', async () => {
    const c = await customer();
    await gifts.give(
      c.id,
      {
        kind: 'discount',
        reason: 'loyal',
        rewardType: 'amount',
        value: 15_000,
        notify: false,
      },
      owner,
    );
    expect(deliver).not.toHaveBeenCalled();
    const [g] = (await gifts.view(c.id)).gifts;
    expect(g.notified).toBeNull();
  });

  it('chegaralar: foiz dastur chegarasidan oshmaydi; bonus dastur o‘chiq bo‘lsa yo‘q; begona mijoz', async () => {
    const c = await customer();
    await expect(
      gifts.give(
        c.id,
        { kind: 'discount', reason: 'other', rewardType: 'percent', value: 31 },
        owner,
      ),
    ).rejects.toThrow('30%');
    await expect(
      gifts.give(
        c.id,
        { kind: 'bonus', reason: 'other', value: 10_000 },
        owner,
      ),
    ).rejects.toThrow('o‘chiq');
    await expect(
      gifts.give(
        '99999999-9999-4999-8999-999999999999',
        { kind: 'discount', reason: 'other', value: 10 },
        owner,
      ),
    ).rejects.toThrow('Mijoz topilmadi');
  });

  it('bonus ko‘rinishida: lot tushadi, izohsiz (mijozga ko‘rinadi), sovg‘a izi qoladi', async () => {
    await bonus.updateProgram({
      enabled: true,
      cashbackPercent: 3,
      maxPayPercent: 30,
      validMonths: 12,
      kabinetGift: 0,
      birthdayGift: 0,
    });
    const c = await customer('777');
    const view = await gifts.give(
      c.id,
      { kind: 'bonus', reason: 'unhappy', value: 25_000, note: 'Dog‘ ketmadi' },
      operator,
    );
    expect(view.available).toBe(25_000);
    expect(view.history[0]).toMatchObject({ kind: 'manual', note: null });
    expect(view.gifts[0]).toMatchObject({
      kind: 'bonus',
      status: 'bonus',
      note: 'Dog‘ ketmadi',
    });
    expect(await availableGifts(ds.manager, COMPANY, c.id)).toHaveLength(0);
  });

  it('operatorga: bonus, sovg‘a va qarz bitta joyda; dastur o‘chiq bo‘lsa bonus aytilmaydi', async () => {
    const program = {
      enabled: true,
      cashbackPercent: 3,
      maxPayPercent: 30,
      validMonths: 12,
      kabinetGift: 0,
      birthdayGift: 0,
    };
    await bonus.updateProgram(program);
    const c = await customer('778');
    await gifts.give(
      c.id,
      { kind: 'bonus', reason: 'loyal', value: 25_000 },
      operator,
    );
    await gifts.give(
      c.id,
      { kind: 'discount', reason: 'late', rewardType: 'percent', value: 10 },
      operator,
    );
    await ds.query(`UPDATE customers SET debt_balance = 408000 WHERE id = $1`, [
      c.id,
    ]);
    const perks = await customerPerks(ds.manager, COMPANY, c.id);
    expect(perks).toMatchObject({
      bonus: 25_000,
      bonusMaxPercent: 30,
      debt: 408_000,
      gifts: [{ rewardType: 'percent', rewardValue: 10, code: null }],
    });
    expect(perks.bonusExpiry?.amount).toBe(25_000);
    // Yangi buyurtmaga qo'llanmaydigan bonus mijozga va'da qilinmasin.
    await bonus.updateProgram({ ...program, enabled: false });
    expect(await customerPerks(ds.manager, COMPANY, c.id)).toMatchObject({
      bonus: 0,
      bonusExpiry: null,
      debt: 408_000,
    });
    await bonus.updateProgram(program);
  });

  it('ochiq buyurtmasi bor mijozga bonus: oyna ham, xabar ham pul qayerga ketganini aytadi', async () => {
    const c = await customer(null);
    const o = await order(c.id); // 200 000, chegara 30% = 60 000
    const before = await gifts.view(c.id);
    expect(before.hasTelegram).toBe(false);
    expect(before.openOrders).toEqual([
      { orderNumber: o.orderNumber, amount: 60_000 },
    ]);
    expect(new Date(before.bonusUntil).getTime()).toBeGreaterThan(Date.now());

    const part = await gifts.give(
      c.id,
      { kind: 'bonus', reason: 'late', value: 40_000 },
      owner,
    );
    expect(part.available).toBe(0);
    expect(part.openOrders).toEqual([
      { orderNumber: o.orderNumber, amount: 20_000 },
    ]);
    const first = deliver.mock.calls[0][2][0].text as string;
    expect(first).toContain(`${o.orderNumber} buyurtmangizga ishlatildi`);
    expect(first).not.toContain('Balans');
    expect(first).not.toContain('eyingi buyurtmada');

    const rest = await gifts.give(
      c.id,
      { kind: 'bonus', reason: 'late', value: 50_000 },
      owner,
    );
    expect(rest.available).toBe(30_000);
    expect(rest.openOrders).toEqual([]);
    const second = deliver.mock.calls[1][2][0].text as string;
    expect(second).toContain('Balans');
    expect(second).toContain('Qolgani keyingi buyurtmada');
  });

  it('yangi buyurtma ochilib, KEYIN eskisi bekor qilinsa — sovg‘a yangisiga o‘tadi', async () => {
    const c = await customer();
    const before = await order(c.id); // sovg'adan oldin ochilgan — «keyingi» emas
    const give = { kind: 'discount', reason: 'late', value: 10 } as const;
    await gifts.give(c.id, { ...give, rewardType: 'percent' }, owner);
    const old = await order(c.id);
    await attach(old);
    const paid = await order(c.id, { paidAmount: '50000.00' });
    const next = await order(c.id);
    expect(await attach(next)).toEqual([]);
    // Shu orada berilgan boshqa sovg'a — uniki emas, o'z navbatini kutadi.
    await gifts.give(
      c.id,
      { ...give, rewardType: 'percent', value: 25 },
      owner,
    );
    const giftId = await autoGiftOfOrder(ds.manager, old.id);
    await ds
      .getRepository(Order)
      .update({ id: old.id }, { status: 'cancelled' } as Partial<Order>);
    const moved = await ds.transaction((m) =>
      moveGiftToOpenOrder(
        m,
        { companyId: COMPANY, customerId: c.id, createdAt: old.createdAt },
        giftId!,
      ),
    );
    expect(moved).toBe(next.id);
    expect(await autoGiftOfOrder(ds.manager, next.id)).toBe(giftId);
    for (const o of [before, paid]) {
      expect(await autoGiftOfOrder(ds.manager, o.id)).toBeNull();
    }
    expect(await availableGifts(ds.manager, COMPANY, c.id)).toHaveLength(1);
  });

  it('bir paytda ochilgan ikki buyurtma bitta sovg‘ani ikki marta olmaydi', async () => {
    const c = await customer();
    await gifts.give(
      c.id,
      { kind: 'discount', reason: 'late', rewardType: 'percent', value: 10 },
      owner,
    );
    const [a, b] = [await order(c.id), await order(c.id)];
    const got = await Promise.all([attach(a), attach(b)]);
    expect(got.flat()).toEqual(['gift']);
  });

  describe('shaxsiy promokod', () => {
    const promo = new PromotionsService();
    const enter = (o: Order, code: string) =>
      ds.transaction((m) =>
        promo.attachByCode(m, {
          companyId: COMPANY,
          orderId: o.id,
          code,
          source: 'operator',
          actorId: null,
        }),
      );
    const check = (customerId: string | null, code: string) =>
      promo.checkCodeForCustomer(ds.manager, {
        companyId: COMPANY,
        customerId,
        code,
      });
    const giveCode = async (customerId: string, extra = {}) => {
      const { code } = await gifts.suggestCode(customerId, {
        rewardType: 'percent',
        value: 20,
      });
      await gifts.give(
        customerId,
        {
          kind: 'discount',
          reason: 'loyal',
          rewardType: 'percent',
          value: 20,
          code,
          ...extra,
        },
        owner,
      );
      return code;
    };

    it('o‘zi qo‘llanmaydi; egasi yozsa ishlaydi, bir marta; bekor bo‘lsa qaytadi', async () => {
      const c = await customer();
      const code = await giveCode(c.id);
      const text = deliver.mock.calls[0][2][0].text as string;
      expect(text).toContain(code);
      expect(text).toContain('bir marta');
      expect(text).not.toContain('o‘zi qo‘llanadi');

      const o = await order(c.id);
      expect(await attach(o)).toEqual([]);
      expect(await check(c.id, code)).toMatchObject({
        ok: true,
        promotion: { code, rewardType: 'percent' },
      });
      expect(await enter(o, code.toLowerCase())).toMatchObject({
        ok: true,
        promotionId: null,
      });
      const [row] = await loadOrderPromoRows(ds.manager, o.id);
      expect(toPromoRule(row)).toMatchObject({ rewardValue: 20 });
      expect((await gifts.view(c.id)).gifts[0]).toMatchObject({
        code,
        status: 'in_order',
      });
      expect(await enter(o, code)).toEqual({
        ok: false,
        reason: 'already_applied',
      });
      const o2 = await order(c.id);
      expect(await enter(o2, code)).toEqual({
        ok: false,
        reason: 'customer_limit',
      });
      await ds
        .getRepository(Order)
        .update({ id: o.id }, { status: 'cancelled' } as Partial<Order>);
      expect(await enter(o2, code)).toMatchObject({ ok: true });
      // Buyurtmadan olib tashlansa — mijozda qoladi va o'sha joyga qayta yoziladi.
      const [mine] = (await gifts.view(c.id)).gifts;
      await promo.remove(ds.manager, {
        companyId: COMPANY,
        orderId: o2.id,
        actorId: OWNER,
        giftId: mine.id,
      });
      expect((await gifts.view(c.id)).gifts[0].status).toBe('waiting');
      expect(await enter(o2, code)).toMatchObject({ ok: true });
    });

    it('ikki xodim bir paytda bir xil kod bersa — ikkinchisi tushunarli javob oladi', async () => {
      const [a, b] = [await customer(), await customer()];
      const give = (id: string) =>
        gifts.give(
          id,
          {
            kind: 'discount',
            reason: 'loyal',
            rewardType: 'percent',
            value: 20,
            code: 'POYGA20',
          },
          owner,
        );
      const res = await Promise.allSettled([give(a.id), give(b.id)]);
      const failed = res.filter((r) => r.status === 'rejected');
      expect(failed).toHaveLength(1);
      expect(String(failed[0].reason)).toContain('band');
    });

    it('birovga ishlamaydi: xodimga sababi, mijozga «topilmadi»', async () => {
      const a = await customer();
      const b = await customer();
      const code = await giveCode(a.id);
      expect(await enter(await order(b.id), code)).toEqual({
        ok: false,
        reason: 'other_customer',
      });
      for (const who of [b.id, null]) {
        expect(await check(who, code)).toEqual({
          ok: false,
          reason: 'not_found',
        });
        // Buyurtma ochayotgan operator esa sababini biladi — saqlashdagidek.
        expect(
          await promo.checkCodeForCustomer(ds.manager, {
            companyId: COMPANY,
            customerId: who,
            code,
            forStaff: true,
          }),
        ).toEqual({ ok: false, reason: 'other_customer' });
      }
    });

    it('muddatsiz, muddati o‘tgan va qaytarib olingan kod', async () => {
      const c = await customer();
      const forever = await giveCode(c.id, { noExpiry: true });
      const [g] = (await gifts.view(c.id)).gifts;
      expect(g).toMatchObject({ expiresAt: null, status: 'waiting' });
      expect(await check(c.id, forever)).toMatchObject({ ok: true });
      await gifts.revoke(g.id, owner);
      expect(await check(c.id, forever)).toEqual({
        ok: false,
        reason: 'inactive',
      });
      // Ikkinchi sovg'aning kodi boshqa — eskisi tarixda band.
      const second = await giveCode(c.id);
      expect(second).not.toBe(forever);
      await ds.query(
        `UPDATE customer_gifts SET expires_at = now() - interval '1 day' WHERE code = $1`,
        [second],
      );
      expect(await check(c.id, second)).toEqual({
        ok: false,
        reason: 'expired',
      });
      await expect(
        gifts.give(
          c.id,
          { kind: 'discount', reason: 'loyal', value: 20, code: second },
          owner,
        ),
      ).rejects.toThrow('band');
    });

    it('o‘zi qo‘llanadigan sovg‘a bilan birga: ikkalasi nomzod, muddatsizi oxirida', async () => {
      const c = await customer();
      const code = await giveCode(c.id);
      const auto = (extra: object) =>
        gifts.give(
          c.id,
          {
            kind: 'discount',
            reason: 'late',
            rewardType: 'percent',
            value: 10,
            ...extra,
          },
          owner,
        );
      await auto({ noExpiry: true });
      await auto({ validMonths: 1 });
      const list = await availableGifts(ds.manager, COMPANY, c.id);
      expect(list.map((x) => x.expiresAt === null)).toEqual([false, true]);
      expect(
        await availableGifts(ds.manager, COMPANY, c.id, 'all'),
      ).toHaveLength(3);
      const o = await order(c.id);
      expect(await enter(o, code)).toMatchObject({ ok: true });
      expect(await attach(o)).toEqual(['gift']);
      expect(await attach(o)).toEqual([]);
      expect(await loadOrderPromoRows(ds.manager, o.id)).toHaveLength(2);
    });
  });

  it('qaytarib olish: buyurtmada turgan bo‘lsa yo‘q; bo‘lmasa — keyingi buyurtmaga tushmaydi', async () => {
    const c = await customer();
    const v = await gifts.give(
      c.id,
      { kind: 'discount', reason: 'other', value: 10 },
      owner,
    );
    const o = await order(c.id);
    await attach(o);
    await expect(gifts.revoke(v.gifts[0].id, owner)).rejects.toThrow(
      'buyurtmada',
    );
    await ds
      .getRepository(OrderPromotion)
      .update({ orderId: o.id }, { removedAt: new Date() });
    const after = await gifts.revoke(v.gifts[0].id, owner);
    expect(after.gifts[0].status).toBe('revoked');
    expect(await attach(await order(c.id))).toEqual([]);
  });

  it('Kabinet QR: xodim skanerlab mijozni, sovg‘asini va ochiq buyurtmasini topadi', async () => {
    process.env.JWT_SECRET = 'qr-sinov';
    const c = await customer();
    await gifts.give(
      c.id,
      {
        kind: 'discount',
        reason: 'loyal',
        rewardType: 'amount',
        value: 20_000,
      },
      owner,
    );
    const open = await order(c.id);
    await order(c.id, { status: 'completed' } as Partial<Order>);
    const { code } = customerQrCode('qr-sinov', COMPANY, c.id);
    const found = await gifts.scan(code);
    expect(found.customer).toMatchObject({ id: c.id, fullName: c.fullName });
    expect(found.gifts).toHaveLength(1);
    expect(found.orders.map((o) => o.id)).toEqual([open.id]);
    const old = customerQrCode(
      'qr-sinov',
      COMPANY,
      c.id,
      Date.now() - 5 * QR_STEP_MS,
    );
    await expect(gifts.scan(old.code)).rejects.toThrow('eskirgan');
    await expect(gifts.scan('k7m4qx')).rejects.toThrow('QR kodi emas');
  });

  it('Kabinetda ro‘yxatdan o‘tgani uchun bonus: xabar BIR marta, dastur o‘chiq bo‘lsa yo‘q', async () => {
    const program = {
      enabled: true,
      cashbackPercent: 3,
      maxPayPercent: 30,
      validMonths: 12,
      kabinetGift: 20_000,
      birthdayGift: 0,
    };
    // Xabar kutilmaydi (`giveKabinetGift`) — lot belgilanguncha qaraymiz.
    const notified = async (customerId: string) => {
      for (let i = 0; i < 100; i++) {
        const lot = await ds
          .getRepository(BonusLot)
          .findOneBy({ customerId, kind: 'kabinet' });
        if (lot?.notified) return lot;
        await new Promise((r) => setTimeout(r, 20));
      }
      throw new Error('xabar ketmadi');
    };
    type Sent = {
      to: string;
      text: string;
      meta: {
        textRu: string;
        feed: { kind: string; facts: { uz: [string, string][] } };
      };
    };
    const sent = () =>
      deliver.mock.calls.flatMap((c) => (c as unknown[])[2] as Sent[]);

    await bonus.updateProgram({ ...program, enabled: false });
    const off = await customer();
    await gifts.giveKabinetGift(COMPANY, off.id);
    expect(
      await ds.getRepository(BonusLot).countBy({ customerId: off.id }),
    ).toBe(0);

    await bonus.updateProgram(program);
    const c = await customer('880777');
    await Promise.all([
      gifts.giveKabinetGift(COMPANY, c.id),
      gifts.giveKabinetGift(COMPANY, c.id),
    ]);
    const lot = await notified(c.id);
    await gifts.giveKabinetGift(COMPANY, c.id);
    expect(lot.notified).toEqual({ telegram: true, app: true });
    expect(sent()).toHaveLength(1);
    const [m] = sent();
    expect(m.to).toBe('880777');
    expect(m.text).toContain('Ro‘yxatdan o‘tganingiz uchun sovg‘a');
    expect(m.text).toContain('summaning 30% igacha');
    expect(m.meta.textRu).toContain('Подарок за регистрацию');
    expect(m.meta.feed.kind).toBe('gift');

    // Telegram'siz, ochiq buyurtmasi bor: xabar Kabinetga, pul qayerga ketgani aytiladi.
    deliver.mockClear();
    const web = await customer();
    const open = await order(web.id);
    await gifts.giveKabinetGift(COMPANY, web.id);
    expect((await notified(web.id)).notified).toEqual({
      telegram: false,
      app: true,
    });
    expect(sent()[0].to).toBe('');
    expect(sent()[0].meta.feed.facts.uz.map(([label]) => label)).toEqual([
      'Sizga bonus',
      `№\u00a0${open.orderNumber} buyurtmangizga ishlatildi`,
    ]);
  });
});
