import { join } from 'path';
import { DataSource } from 'typeorm';
import { ServiceFulfillmentScope, ServiceUnitType } from '../../common/enums';
import { Company } from '../../entities/company.entity';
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
let ds: DataSource;
let companyId = COMPANY;
let service: ServicesService;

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
  service = new ServicesService(
    ds.getRepository(Service),
    { requireCompanyId: () => companyId } as never,
    { record: () => Promise.resolve() } as never,
    {} as never,
  );
}, 60000);

afterAll(() => ds?.destroy());
beforeEach(async () => {
  companyId = COMPANY;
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
  const res = await service.updateCategory({
    key: 'korpa',
    itemName: 'Ko‘rpacha',
    itemKind: 'quilt',
    itemNameRu: 'Курпача',
    addons: [{ ...a.addons[0], price: 3000 }],
  });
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
    service.updateCategory({ key: 'parda', itemName: 'GILAM' }),
  ).rejects.toThrow('Bunday kategoriya bor');
  companyId = OTHER;
  await expect(
    service.updateCategory({ key: 'gilam', itemName: 'X' }),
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
  const picked = ['quilt.single', 'quilt.down'];
  await service.createFromTemplates({
    items: picked.map((key) => ({
      key,
      pricePerUnit: 70000,
      washerRate: 5000,
    })),
  });
  const rows = await service.catalog();
  expect(rows.map((r) => [r.name, r.groupKey, r.autoNamed])).toEqual([
    ['Ko‘rpa yuvish (1 kishilik)', 'korpa', true],
    ['Ko‘rpa yuvish (Par)', 'korpa', true],
  ]);
  expect(rows[1].translations.ru).toMatchObject({
    itemName: 'Одеяло',
    variantName: 'Пуховое',
  });
  const left = (await service.templates()).map((t) => t.key);
  expect(left).not.toEqual(expect.arrayContaining([picked[0]]));
  expect(left).toContain('quilt.double');
});

it('shablonda qayerda yuvishni rahbar tanlaydi; ikkalasida joyida narxi alohida', async () => {
  const [both, own] = await service.createFromTemplates({
    items: [
      {
        key: 'mattress.single',
        scope: ServiceFulfillmentScope.BOTH,
        pricePerUnit: 120000,
        onSitePricePerUnit: 150000,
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
      item('quilt.single', 'Kichik'),
      item('quilt.single', 'To‘y uchun'),
      item('quilt.double'),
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
  expect(rows[0].translations.ru?.variantName).toBe('Двуспальное');

  await expect(
    service.createFromTemplates({
      items: [item('toy.small'), item('quilt.down', 'KICHIK')],
    }),
  ).rejects.toThrow('«Ko‘rpa» kategoriyasida «KICHIK» allaqachon bor');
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
