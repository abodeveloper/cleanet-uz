import { UserRole } from '../../common/enums';
import { User } from '../../entities/user.entity';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { ServiceFulfillmentScope, ServiceUnitType } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { Service } from '../../entities/service.entity';
import { ServicesService } from './services.service';

/**
 * Kategoriya — buyum nomi bir xil xizmatlar (alohida jadval emas). Umumiy
 * qismi birdan yangilanadi, narx va ish haqi har turda o'ziniki.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_service_category`,
};
const COMPANY = '99999999-1111-4999-8999-999999999999';
const OTHER = '99999999-2222-4999-8999-999999999999';
const CUSTOMER = '99999999-3333-4999-8999-999999999999';
let ds: DataSource;
let companyId = COMPANY;
let service: ServicesService;
/** Ish haqi o'zgarishi tarif yo'lidan o'tgani. */
let rateChanges: unknown[] = [];
let rateError: Error | null = null;

beforeAll(async () => {
  const admin = new DataSource({
    type: 'postgres',
    ...DB,
    database: 'postgres',
  });
  await admin.initialize();
  const exists: unknown[] = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [DB.database],
  );
  if (!exists.length) await admin.query(`CREATE DATABASE "${DB.database}"`);
  await admin.destroy();
  ds = new DataSource({
    type: 'postgres',
    ...DB,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  await ds.getRepository(Company).save([
    { id: COMPANY, name: 'A' },
    { id: OTHER, name: 'B' },
  ]);
  await ds.getRepository(Customer).save({
    id: CUSTOMER,
    companyId: COMPANY,
    fullName: 'Mijoz',
    phoneNumber: '+998901112233',
  });
  service = new ServicesService(
    ds.getRepository(Service),
    { requireCompanyId: () => companyId } as never,
    { record: () => Promise.resolve() } as never,
    {
      changeServiceRates: (rows: unknown, from: string) => {
        if (rateError) return Promise.reject(rateError);
        rateChanges.push([from, rows]);
        return Promise.resolve();
      },
    } as never,
  );
}, 60000);

afterAll(() => ds?.destroy());
beforeEach(async () => {
  companyId = COMPANY;
  rateChanges = [];
  rateError = null;
  await ds.getRepository(OrderItem).createQueryBuilder().delete().execute();
  await ds.getRepository(Order).createQueryBuilder().delete().execute();
  await ds.getRepository(Service).createQueryBuilder().delete().execute();
});

const add = (p: Record<string, unknown>) =>
  service.create({
    pricePerUnit: 70000,
    unitType: ServiceUnitType.PIECE,
    fulfillmentScope: ServiceFulfillmentScope.WORKSHOP,
    ...p,
  } as never);
const edit = (id: string, p: Record<string, unknown>) =>
  service.update(id, p as never, {} as never);
const actor = {} as never;
const lay = { name: 'Solib berish', price: 2000, leg: 'delivery' };

it('nom o‘zi tuziladi; yangi tur kategoriyaning rasmi, tarjimasi va qo‘shimchasini oladi', async () => {
  const first = await add({
    itemName: 'Ko‘rpa',
    itemKind: 'quilt',
    addons: [lay],
    translations: { ru: { itemName: 'Одеяло' } },
  });
  expect(first.name).toBe('Ko‘rpa yuvish');
  const second = await add({ itemName: "ko'rpa", variantName: 'qalin' });
  expect(second).toMatchObject({
    name: 'Ko‘rpa yuvish (qalin)',
    itemName: 'Ko‘rpa',
    itemKind: 'quilt',
  });
  expect(second.translations.ru?.itemName).toBe('Одеяло');
  expect(second.addons).toMatchObject([lay]);
  const rows = await service.catalog();
  expect(new Set(rows.map((r) => r.groupKey)).size).toBe(1);
});

it('tizim tuzgan nom turiga ergashadi, rahbar yozgani — yo‘q; band nom rad', async () => {
  const auto = await add({ itemName: 'Ko‘rpa', variantName: 'qalin' });
  expect((await edit(auto.id, { variantName: 'yupqa' })).name).toBe(
    'Ko‘rpa yuvish (yupqa)',
  );
  const own = await add({
    name: 'Maxsus',
    itemName: 'Ko‘rpa',
    variantName: 'x',
  });
  expect((await edit(own.id, { variantName: 'y' })).name).toBe('Maxsus');
  expect((await edit(own.id, { name: '' })).name).toBe('Ko‘rpa yuvish (y)');
  await expect(
    edit(own.id, { variantName: 'yupqa', name: '' }),
  ).rejects.toThrow('Bu nomdagi xizmat mavjud');
});

it('kategoriya tahriri hamma turiga: narx tegilmaydi, qo‘shimcha id si saqlanadi', async () => {
  const a = await add({ itemName: 'Korpa', addons: [lay] });
  const b = await add({
    itemName: 'Korpa',
    variantName: 'qalin',
    pricePerUnit: 80000,
    addons: [{ ...lay, name: 'Solib  berish', price: 500 }],
  });
  const onSite = await add({
    itemName: 'Korpa',
    variantName: 'joyida',
    fulfillmentScope: ServiceFulfillmentScope.ON_SITE,
  });
  const oldId = b.addons[0].id;
  expect(oldId).not.toBe(a.addons[0].id);
  const res = await service.updateCategory(
    {
      key: 'korpa',
      itemName: 'Ko‘rpacha',
      itemKind: 'quilt',
      itemNameRu: 'Курпача',
      addons: [{ ...a.addons[0], price: 3000 }],
    },
    actor,
  );
  expect(res).toEqual({ key: 'korpacha', updated: 3 });
  const rows = new Map((await service.catalog()).map((r) => [r.id, r]));
  expect(rows.get(b.id)).toMatchObject({
    name: 'Ko‘rpacha yuvish (qalin)',
    pricePerUnit: '80000.00',
    addons: [{ id: oldId, price: 3000 }],
    translations: { ru: { itemName: 'Курпача' } },
  });
  expect(rows.get(onSite.id)?.addons).toEqual([]);
});

it('boshqa kategoriya nomiga o‘zgarmaydi va begona korxonaga tegmaydi', async () => {
  await add({ itemName: 'Gilam' });
  await add({ itemName: 'Parda' });
  await expect(
    service.updateCategory({ key: 'parda', itemName: 'GILAM' }, actor),
  ).rejects.toThrow('Bunday kategoriya bor');
  companyId = OTHER;
  await expect(
    service.updateCategory({ key: 'gilam', itemName: 'X' }, actor),
  ).rejects.toThrow(/topilmadi/);
});

it('tur boshqa kategoriyaga ko‘chsa o‘sha kategoriyaniki bo‘ladi', async () => {
  await add({ itemName: 'Gilam', itemKind: 'carpet', addons: [lay] });
  const p = await add({
    itemName: 'Parda',
    variantName: 'ipak',
    itemKind: 'curtain',
  });
  expect(await edit(p.id, { itemName: 'Gilam' })).toMatchObject({
    name: 'Gilam yuvish (ipak)',
    itemKind: 'carpet',
    addons: [lay],
  });
});

it('shablondan bir nechta tur — bitta kategoriya, keyin ular ro‘yxatda yo‘q', async () => {
  const picked = ['toshak.single', 'toshak.double'];
  await service.createFromTemplates({
    items: picked.map((key) => ({
      key,
      pricePerUnit: 70000,
      washerRate: 5000,
    })),
  });
  const rows = await service.catalog();
  expect(rows.map((r) => [r.name, r.groupKey, r.autoNamed])).toEqual([
    ['To‘shak yuvish (1 kishilik)', 'toshak', true],
    ['To‘shak yuvish (2 kishilik)', 'toshak', true],
  ]);
  expect(rows[1].translations.ru).toMatchObject({
    variantName: 'Двуспальный',
    sizeName: 'Двуспальный',
  });
  const left = (await service.templates()).map((t) => t.key);
  expect(left.some((k) => picked.includes(k))).toBe(false);
  expect(left).toContain('mattress.double');
});

it('shablonda qayerda yuvishni rahbar tanlaydi; ikkalasida joyida narxi alohida', async () => {
  const [both, own] = await service.createFromTemplates({
    items: [
      {
        key: 'mattress.single',
        scope: ServiceFulfillmentScope.BOTH,
        pricePerUnit: 120000,
        onSitePricePerUnit: 150000,
        expressPricePerUnit: 160000,
      },
      {
        key: 'sofa.corner',
        scope: ServiceFulfillmentScope.WORKSHOP,
        pricePerUnit: 200000,
        onSitePricePerUnit: 1,
      },
    ],
  });
  expect(both).toMatchObject({
    fulfillmentScope: 'both',
    pricePerUnit: '120000',
    onSitePricePerUnit: '150000',
    expressPricePerUnit: '160000',
  });
  // Faqat sexda — joyida narxi saqlanmaydi.
  expect(own).toMatchObject({
    fulfillmentScope: 'workshop',
    onSitePricePerUnit: null,
  });
});

it('shablonda turi o‘zgartiriladi va o‘ziniki qo‘shiladi; takror bo‘lsa HECH NARSA qo‘shilmaydi', async () => {
  const item = (key: string, variantName?: string | null) => ({
    key,
    variantName,
    pricePerUnit: 1000,
  });
  await service.createFromTemplates({
    items: [
      item('toshak.single', 'Kichik'),
      item('toshak.single', 'To‘y uchun'),
      item('toshak.double'),
    ],
  });
  const rows = await service.catalog();
  expect(rows.map((r) => r.variantName)).toEqual([
    '2 kishilik',
    'Kichik',
    'To‘y uchun',
  ]);
  // O'z nomiga shablon tarjimasi yopishmaydi.
  expect(rows[1].translations.ru?.variantName ?? null).toBeNull();
  expect(rows[0].translations.ru?.variantName).toBe('Двуспальный');

  await expect(
    service.createFromTemplates({
      items: [item('toy.small'), item('toshak.single', 'KICHIK')],
    }),
  ).rejects.toThrow('«To‘shak» kategoriyasida «KICHIK» allaqachon bor');
  expect(await service.catalog()).toHaveLength(3);
});

it('turni qatorning o‘zida nomlash: boshqa maydonlar tegilmaydi', async () => {
  const s = await add({ itemName: 'Gilam', itemKind: 'carpet', addons: [lay] });
  expect(await edit(s.id, { variantName: 'Oddiy' })).toMatchObject({
    name: 'Gilam yuvish (Oddiy)',
    variantName: 'Oddiy',
    pricePerUnit: '70000.00',
    addons: [lay],
  });
});

describe('o‘chirish va arxiv', () => {
  const orders = () => ds.getRepository(Order);
  let no = 0;
  /** Buyurtma: `items` — shu turga buyum yozilgan, `rest` — faqat kelishuvda. */
  const order = async (items: string[], rest: Record<string, unknown> = {}) => {
    const o = await orders().save(
      orders().create({
        companyId: COMPANY,
        customerId: CUSTOMER,
        orderNumber: ++no,
        ...rest,
      }),
    );
    await ds.getRepository(OrderItem).save(
      items.map((serviceId, i) =>
        ds.getRepository(OrderItem).create({
          companyId: COMPANY,
          orderId: o.id,
          serviceId,
          shortId: `${no}-${i}`,
        }),
      ),
    );
  };
  const ids = async () => (await service.catalog()).map((r) => r.id).sort();
  const row = (id: string) => ds.getRepository(Service).findOneBy({ id });

  it('ishlatilmagani butunlay o‘chadi, ishlatilgani arxivga — ro‘yxatda va shablonda yo‘q', async () => {
    const free = await add({ itemName: 'Parda' });
    const used = await add({ itemName: 'Ko‘rpa', variantName: '1 kishilik' });
    await order([used.id]);
    expect(await service.remove(free.id)).toEqual({
      success: true,
      archived: false,
    });
    expect(await service.remove(used.id)).toEqual({
      success: true,
      archived: true,
    });
    expect(await row(free.id)).toBeNull();
    expect(await row(used.id)).toMatchObject({ isActive: false });
    expect(await ids()).toEqual([]);
    expect((await service.findAll({})).data).toEqual([]);
    expect((await service.archive()).map((r) => r.id)).toEqual([used.id]);
    expect((await service.templates()).map((t) => t.key)).toContain(
      'quilt.single.thin',
    );
    // Ko'rinmay turib buyurtmaga ochilib qolmasin.
    await expect(edit(used.id, { isActive: true })).rejects.toThrow('arxivda');
  });

  it('buyumi yozilmagan buyurtmaning kelishuvidagi tur ham arxivga', async () => {
    const s = await add({ itemName: 'Gilam', addons: [lay] });
    const b = await add({ itemName: 'Parda' });
    await order([], {
      servicePriceRules: [{ serviceId: s.id, unitPrice: '1000' }],
    });
    await order([], {
      serviceAddons: [
        { serviceId: b.id, addonId: 'x', name: 'y', price: '1', leg: 'pickup' },
      ],
    });
    expect((await service.remove(s.id)).archived).toBe(true);
    expect((await service.remove(b.id)).archived).toBe(true);
  });

  it('oldindan belgilangan «odatda» ishi turni ishlatilgan qilmaydi', async () => {
    const s = await add({ itemName: 'Parda' });
    const pick = { serviceId: s.id, addonId: 'x', name: 'Dazmol', price: '1' };
    await order([], {
      serviceAddons: [{ ...pick, leg: 'after_wash', usual: true }],
    });
    expect((await service.remove(s.id)).archived).toBe(false);
  });

  it('kategoriya: aralash turlari birdan; begona korxonaniki va boshqa kategoriya tegilmaydi', async () => {
    const a = await add({ itemName: 'Ko‘rpa', variantName: 'a' });
    await add({ itemName: 'Ko‘rpa', variantName: 'b' });
    const other = await add({ itemName: 'Gilam' });
    await order([a.id]);
    companyId = OTHER;
    await expect(service.removeCategory('korpa')).rejects.toThrow('topilmadi');
    companyId = COMPANY;
    expect(await service.removeCategory('korpa')).toEqual({
      deleted: 1,
      archived: 1,
    });
    expect(await ids()).toEqual([other.id]);
  });

  it('shu nom bilan yangisi qo‘shiladi; qaytarish band bo‘lsa rad, bo‘shasa o‘chiq holatda', async () => {
    const old = await add({ itemName: 'Ko‘rpa', variantName: 'qalin' });
    await order([old.id]);
    await service.remove(old.id);
    const fresh = await add({ itemName: 'Ko‘rpa', variantName: 'qalin' });
    expect(fresh.name).toBe(old.name);
    await expect(service.restore(old.id)).rejects.toThrow('xuddi shunday');
    await edit(fresh.id, { variantName: 'yupqa' });
    // Kategoriya nomi o'zgarsa arxivdagi turi ham ergashadi.
    await service.updateCategory(
      { key: 'korpa', itemName: 'Ko‘rpacha' },
      actor,
    );
    expect(await service.restore(old.id)).toMatchObject({
      name: 'Ko‘rpacha yuvish (qalin)',
      isActive: false,
      archivedAt: null,
    });
    expect(new Set((await service.catalog()).map((r) => r.groupKey)).size).toBe(
      1,
    );
    expect(await ids()).toEqual([old.id, fresh.id].sort());
  });
});

it('ish haqi: yangisi darhol, bori tarif yo‘lidan; nomi o‘zgarsa xodimda qoladi', async () => {
  const iron = {
    name: 'Dazmol',
    price: 9,
    leg: 'after_wash',
    always: true,
    pay: 3000,
  };
  const a = await add({ itemName: 'Parda', addons: [iron] });
  // Doim qilinadigan ishning alohida narxi yo'q.
  expect(a.addons).toMatchObject([{ price: 0, pay: 3000, always: true }]);
  const users = ds.getRepository(User);
  const worker = await users.save(
    users.create({
      companyId: COMPANY,
      fullName: 'N',
      phone: '+998901110000',
      passwordHash: 'x',
      role: UserRole.WASHER,
      workshopWorks: ['parda|dazmol', 'choyshab|dazmol'],
    }),
  );
  const save = (p: object) =>
    service.updateCategory(
      { key: 'parda', itemName: 'Parda', addons: [{ ...a.addons[0], ...p }] },
      actor,
    );
  await save({ pay: 4000, name: 'Bug‘li dazmol' });
  const row = (pay: number) => [
    { serviceId: a.id, addonPay: { [a.addons[0].id]: pay } },
  ];
  expect(rateChanges).toEqual([['now', row(4000)]]);
  expect((await service.findOne(a.id)).addons[0]).toMatchObject({
    name: 'Bug‘li dazmol',
    pay: 3000,
  });
  expect(
    (await users.findOneByOrFail({ id: worker.id })).workshopWorks,
  ).toEqual(['parda|bugli dazmol', 'choyshab|dazmol']);
  // Kategoriya nomi o'zgarsa ruxsat ham ergashadi.
  await service.updateCategory({ key: 'parda', itemName: 'Tyul' }, actor);
  expect(
    (await users.findOneByOrFail({ id: worker.id })).workshopWorks,
  ).toEqual(['tyul|bugli dazmol', 'choyshab|dazmol']);
  await service.updateCategory({ key: 'tyul', itemName: 'Parda' }, actor);
  await save({ pay: 1000 });
  expect(rateChanges[1]).toEqual(['tomorrow', row(1000)]);
});

describe('narxlar: o‘lcham × tur', () => {
  const cell = (
    sizeName: string | null,
    typeName: string | null,
    pricePerUnit: number,
    id?: string,
  ) => ({ id, sizeName, typeName, pricePerUnit });
  const save = (cells: ReturnType<typeof cell>[], removeIds: string[] = []) =>
    service.updatePrices({ key: 'adyol', cells, removeIds }, actor);
  const rows = async () =>
    (await service.catalog()).map((r) => [
      r.variantName,
      Number(r.pricePerUnit),
      Number(r.washerRate),
    ]);

  it('eski turlar id si bilan katakka o‘tadi; yangisi haq va qo‘shimchani o‘xshashidan oladi', async () => {
    const single = await add({
      itemName: 'Adyol',
      variantName: '1 kishilik',
      washerRate: 5000,
      addons: [lay],
      translations: { ru: { variantName: 'Односпальный' } },
    });
    const double = await add({
      itemName: 'Adyol',
      variantName: '2 kishilik',
      washerRate: 8000,
    });
    await save([
      cell('1 kishilik', 'Yupqa', 30000, single.id),
      cell('1 kishilik', 'Qalin', 40000),
      cell('2 kishilik', 'Yupqa', 45000, double.id),
      cell('2 kishilik', 'Qalin', 60000),
    ]);
    expect(await rows()).toEqual([
      ['1 kishilik, qalin', 40000, 5000],
      ['1 kishilik, yupqa', 30000, 5000],
      ['2 kishilik, qalin', 60000, 8000],
      ['2 kishilik, yupqa', 45000, 8000],
    ]);
    const all = await service.catalog();
    expect(all[1]).toMatchObject({
      id: single.id,
      name: 'Adyol yuvish (1 kishilik, yupqa)',
      autoNamed: true,
      unitType: 'piece',
      fulfillmentScope: 'workshop',
    });
    // Tarjima nomidan: eski turniki ham, tayyor kategoriyaniki ham.
    expect(all[0].translations.ru?.variantName).toBe('Односпальный, толстый');
    expect(all[0].addons).toMatchObject([lay]);
    expect(all[0].addons[0].id).not.toBe(all[1].addons[0].id);
  });

  it('haq: borniki tarif yo‘lidan, yangisiniki darhol; xato narxda haq ham o‘zgarmaydi', async () => {
    const a = await add({
      itemName: 'Adyol',
      sizeName: 'Kichik',
      washerRate: 5000,
      packagerRate: 2000,
    });
    const pay = (second: string) =>
      service.updatePrices(
        {
          key: 'adyol',
          cells: [
            { ...cell('Kichik', null, 100, a.id), washerRate: 6000 },
            { ...cell(second, null, 200), washerRate: 9000 },
          ],
          removeIds: [],
          rateEffectiveFrom: 'now',
        },
        actor,
      );
    await expect(pay('KICHIK')).rejects.toThrow('ikki marta');
    expect(rateChanges).toEqual([]);
    await pay('Katta');
    expect(rateChanges).toEqual([
      ['now', [{ serviceId: a.id, washerRate: 6000 }]],
    ]);
    const all = await service.catalog();
    expect(
      all.map((s) => [
        s.sizeName,
        Number(s.washerRate),
        Number(s.packagerRate),
      ]),
    ).toEqual([
      ['Katta', 9000, 2000],
      ['Kichik', 5000, 2000],
    ]);
  });

  it('tezkor va joyida narxi: yuborilmasa tegilmaydi, null — asosiy narx, joyiga to‘g‘ri kelmasa yozilmaydi', async () => {
    const a = await add({
      itemName: 'Adyol',
      sizeName: 'Kichik',
      fulfillmentScope: ServiceFulfillmentScope.BOTH,
      expressPricePerUnit: 90000,
      onSitePricePerUnit: 80000,
    });
    const extra = async () =>
      (await service.catalog()).map((s) =>
        [s.expressPricePerUnit, s.onSitePricePerUnit].map((v) =>
          v == null ? null : Number(v),
        ),
      );
    const first = cell('Kichik', null, 70000, a.id);
    await save([first]);
    expect(await extra()).toEqual([[90000, 80000]]);
    await save([
      { ...first, expressPricePerUnit: 95000, onSitePricePerUnit: null },
      {
        ...cell('Yangi', null, 100),
        expressPricePerUnit: 150,
        onSitePricePerUnit: 100,
      },
    ] as never);
    expect(await extra()).toEqual([
      [95000, null],
      [150, null],
    ]);
    await edit(a.id, { fulfillmentScope: ServiceFulfillmentScope.ON_SITE });
    await save([{ ...first, expressPricePerUnit: 5 }] as never);
    expect((await extra())[0]).toEqual([null, null]);
  });

  it('haq rad etilsa narxlar ham saqlanmaydi', async () => {
    const a = await add({ itemName: 'Adyol', washerRate: 5000 });
    const before = await rows();
    rateError = new Error('pasaytirish');
    await expect(
      service.updatePrices(
        {
          key: 'adyol',
          cells: [{ ...cell(null, null, 1, a.id), washerRate: 1 }],
          removeIds: [],
        },
        actor,
      ),
    ).rejects.toThrow('pasaytirish');
    expect(await rows()).toEqual(before);
  });

  it('nomlar almashadi; bo‘shagani o‘chadi; ro‘yxatda yo‘g‘i tegilmaydi', async () => {
    const a = await add({ itemName: 'Adyol', sizeName: 'Kichik' });
    const b = await add({ itemName: 'Adyol', sizeName: 'Katta' });
    const gone = await add({ itemName: 'Adyol', sizeName: 'Eski' });
    await add({ itemName: 'Adyol', sizeName: 'Keyin qo‘shilgan' });
    await save(
      [cell('Katta', null, 1000, a.id), cell('Kichik', null, 2000, b.id)],
      [gone.id],
    );
    const all = await service.catalog();
    expect(all.map((s) => [s.id === a.id, s.name])).toEqual([
      [true, 'Adyol yuvish (Katta)'],
      [false, 'Adyol yuvish (Keyin qo‘shilgan)'],
      [false, 'Adyol yuvish (Kichik)'],
    ]);
  });

  it('takror, nomsiz va begona tur — hech narsa o‘zgarmaydi', async () => {
    const a = await add({ itemName: 'Adyol', sizeName: 'Kichik' });
    const other = await add({ itemName: 'Gilam' });
    const before = await rows();
    await expect(
      save([cell('Kichik', null, 1, a.id), cell(null, 'KICHIK', 2)]),
    ).rejects.toThrow('ikki marta');
    await expect(
      save([cell('Kichik', null, 1, a.id), cell(null, ' ', 2)]),
    ).rejects.toThrow('turini yozing');
    await expect(
      save([cell('Kichik', null, 1, a.id)], [other.id]),
    ).rejects.toThrow('sahifani yangilang');
    companyId = OTHER;
    await expect(save([cell('Kichik', null, 1, a.id)])).rejects.toThrow(
      'sahifani yangilang',
    );
    companyId = COMPANY;
    expect(await rows()).toEqual(before);
  });

  it('eski oyna to‘liq nomni o‘zgartirmasa qismlar qoladi', async () => {
    const s = await add({
      itemName: 'Adyol',
      sizeName: '2 kishilik',
      typeName: 'Qalin',
    });
    expect(
      await edit(s.id, { variantName: '2 kishilik, qalin' }),
    ).toMatchObject({ sizeName: '2 kishilik', typeName: 'Qalin' });
    expect(await edit(s.id, { typeName: 'Yupqa' })).toMatchObject({
      name: 'Adyol yuvish (2 kishilik, yupqa)',
    });
    expect(await edit(s.id, { variantName: 'Boshqa' })).toMatchObject({
      sizeName: null,
      typeName: null,
    });
  });
});
