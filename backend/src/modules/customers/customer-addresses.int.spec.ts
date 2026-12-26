import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import { User } from '../../entities/user.entity';
import { Company } from '../../entities/company.entity';
import { CustomerAddress } from '../../entities/customer-address.entity';
import { CustomerLocationUpdate } from '../../entities/customer-location-update.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import {
  CARD_ADDRESS_ID,
  CustomerAddressesService,
  type AddressActor,
} from '../customer-app/customer-addresses.service';
import { customerLinks } from './customer-links';

/**
 * Manzillar bitta ro'yxat (2026-12-25): xodim va mijoz bir xil narsani ko'radi,
 * asosiysi kartada ham turadi, mijoz uni almashtirsa ochiq buyurtma manzili
 * o'zgarmaydi — haqiqiy baza.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_customer_addresses`,
};
const COMPANY = '66666666-6666-4666-8666-666666666666';
const STAFF: AddressActor = {
  kind: 'staff',
  userId: '77777777-7777-4777-8777-777777777777',
};

let ds: DataSource;
let service: CustomerAddressesService;
let phone = 0;

const customers = () => ds.getRepository(Customer);
const person = (fields: Partial<Customer> = {}) =>
  customers().save(
    customers().create({
      companyId: COMPANY,
      fullName: 'Kamola',
      phoneNumber: `+99890100${String(1000 + ++phone)}`,
      ...fields,
    }),
  );
const order = (customerId: string, fields: Partial<Order> = {}) =>
  ds.getRepository(Order).save(
    ds.getRepository(Order).create({
      companyId: COMPANY,
      customerId,
      orderNumber: ++phone,
      ...fields,
    }),
  );
const card = (id: string) => customers().findOneByOrFail({ id });
const readOrder = (id: string) =>
  ds.getRepository(Order).findOneByOrFail({ id });
const list = (id: string) => service.list(COMPANY, id);

const HOME = {
  label: 'home' as const,
  address: 'Yunusobod 4-kvartal, 12-uy',
  lat: 41.36,
  lng: 69.28,
  entrance: '2',
  apartment: '5',
};
const WORK = {
  label: 'work' as const,
  address: 'Amir Temur shoh ko‘chasi, 107',
  lat: 41.31,
  lng: 69.27,
};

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
  await ds
    .getRepository(Company)
    .save(ds.getRepository(Company).create({ id: COMPANY, name: 'Sinov' }));
  await ds.getRepository(User).save(
    ds.getRepository(User).create({
      id: STAFF.kind === 'staff' ? STAFF.userId : undefined,
      companyId: COMPANY,
      fullName: 'Jasur',
      phone: '+998933330077',
      passwordHash: 'x',
      role: UserRole.OPERATOR,
    }),
  );
  service = new CustomerAddressesService(ds.getRepository(CustomerAddress));
});

afterAll(async () => {
  await ds?.destroy();
});

it('birinchi manzil asosiy bo‘ladi va kartaga yoziladi; ikkinchisi kartani o‘zgartirmaydi', async () => {
  const c = await person();
  await service.create(COMPANY, c.id, HOME);
  await service.create(COMPANY, c.id, WORK);
  expect((await list(c.id)).map((a) => [a.label, a.main, a.exact])).toEqual([
    ['home', true, true],
    ['work', false, true],
  ]);
  expect(await card(c.id)).toMatchObject({
    address: HOME.address,
    addressDetails: '2-podyezd, 5-xonadon',
    locationLat: '41.3600000',
    locationSource: 'customer',
  });
});

it('xodim yozgan karta manzili ro‘yxatda ko‘rinadi; tahrirlansa nom oladi, ikkita bo‘lib qolmaydi', async () => {
  const c = await person({
    address: 'Chilonzor 9-kvartal, 14-uy',
    addressDetails: '3-podyezd, 22-xonadon · Mo‘ljal: Makro, orqasi',
  });
  const [only] = await list(c.id);
  expect(only).toMatchObject({
    id: CARD_ADDRESS_ID,
    main: true,
    location: null,
    entrance: '3',
    apartment: '22',
    landmark: 'Makro, orqasi',
  });
  await service.update(
    COMPANY,
    c.id,
    CARD_ADDRESS_ID,
    { ...only, label: 'home', lat: 41.28, lng: 69.2 },
    STAFF,
  );
  const after = await list(c.id);
  expect(after).toHaveLength(1);
  // Xodim xaritada qo'ygan nuqta — taxminiy.
  expect(after[0]).toMatchObject({ label: 'home', main: true, exact: false });
  expect(await card(c.id)).toMatchObject({
    locationSource: 'map',
    addressDetails: '3-podyezd, 22-xonadon · Mo‘ljal: Makro, orqasi',
  });
});

it('mijoz asosiy manzilni boshqa joyga ko‘chirsa — ochiq buyurtma oldingi manzilda qoladi', async () => {
  const c = await person();
  await service.create(COMPANY, c.id, HOME);
  const open = await order(c.id);
  const sameText = await order(c.id, { serviceAddress: HOME.address });
  const own = await order(c.id, { serviceAddress: 'Sergeli 5' });
  const done = await order(c.id, { status: 'completed' as never });
  const [home] = await list(c.id);
  await service.update(COMPANY, c.id, home.id, {
    ...HOME,
    address: 'Mirzo Ulug‘bek 1',
    lat: 41.33,
    lng: 69.33,
  });
  expect((await card(c.id)).address).toBe('Mirzo Ulug‘bek 1');
  expect(await readOrder(open.id)).toMatchObject({
    serviceAddress: HOME.address,
    serviceAddressDetails: '2-podyezd, 5-xonadon',
    serviceLocationLat: '41.3600000',
    servicePinSource: 'customer',
  });
  expect((await readOrder(sameText.id)).serviceLocationLat).toBe('41.3600000');
  expect(await readOrder(own.id)).toMatchObject({
    serviceAddress: 'Sergeli 5',
    serviceLocationLat: null,
  });
  expect((await readOrder(done.id)).serviceAddress).toBeNull();
});

it('podyezd yoki mo‘ljal o‘zgarsa buyurtmaga ko‘chadi; xodim xatoni tuzatsa ham', async () => {
  const c = await person();
  const home = await service.create(COMPANY, c.id, HOME);
  const open = await order(c.id);
  await service.update(COMPANY, c.id, home.id, { ...HOME, landmark: 'Maktab' });
  expect((await readOrder(open.id)).serviceAddress).toBeNull();
  expect((await card(c.id)).addressDetails).toContain('Mo‘ljal: Maktab');
  await service.update(
    COMPANY,
    c.id,
    home.id,
    { ...HOME, address: 'Yunusobod 4-kvartal, 21-uy' },
    STAFF,
  );
  expect((await readOrder(open.id)).serviceAddress).toBeNull();
  expect(await card(c.id)).toMatchObject({
    address: 'Yunusobod 4-kvartal, 21-uy',
    // Nuqta joyida — mijoz belgilaganicha aniq qoladi.
    locationSource: 'customer',
  });
});

it('boshqasini asosiy qilish: karta almashadi, oldingisi yo‘qolmaydi, buyurtma joyida', async () => {
  const c = await person({ address: 'Qo‘yliq 3' });
  const work = await service.create(COMPANY, c.id, WORK, STAFF);
  const open = await order(c.id);
  await service.makeMain(COMPANY, c.id, work.id, STAFF);
  expect((await list(c.id)).map((a) => [a.address, a.main])).toEqual([
    [WORK.address, true],
    ['Qo‘yliq 3', false],
  ]);
  expect((await readOrder(open.id)).serviceAddress).toBe('Qo‘yliq 3');
  expect((await card(c.id)).address).toBe(WORK.address);
});

it('haydovchi aniqlagan nuqta ro‘yxatda ko‘rinadi va tahrirda saqlanadi', async () => {
  const c = await person();
  const home = await service.create(COMPANY, c.id, HOME, STAFF);
  expect(home.exact).toBe(false);
  await customers().update(c.id, {
    locationLat: '41.3605000',
    locationLng: '69.2805000',
    locationSource: 'field',
  });
  const [seen] = await list(c.id);
  expect(seen).toMatchObject({
    id: home.id,
    main: true,
    exact: true,
    location: { lat: 41.3605, lng: 69.2805 },
  });
  await service.update(COMPANY, c.id, home.id, {
    ...HOME,
    lat: 41.3605,
    lng: 69.2805,
    floor: '3',
  });
  expect((await card(c.id)).locationSource).toBe('field');
});

it('asosiysi o‘chsa keyingisi asosiy; oxirgisi o‘chsa karta ham bo‘shaydi', async () => {
  const c = await person();
  const home = await service.create(COMPANY, c.id, HOME);
  const work = await service.create(COMPANY, c.id, WORK);
  await service.remove(COMPANY, c.id, home.id);
  expect((await list(c.id)).map((a) => [a.id, a.main])).toEqual([
    [work.id, true],
  ]);
  await service.remove(COMPANY, c.id, work.id);
  expect(await list(c.id)).toEqual([]);
  expect(await card(c.id)).toMatchObject({
    address: null,
    locationLat: null,
    locationSource: null,
  });
  const other = await person({ address: 'Begona' });
  await expect(service.remove(COMPANY, other.id, home.id)).rejects.toThrow(
    'Manzil topilmadi',
  );
  expect(
    await ds
      .getRepository(CustomerLocationUpdate)
      .countBy({ customerId: c.id }),
  ).toBe(2);
});

it('botdagi «Uy» — nuqtasi yangilanadi, ikkinchi «Uy» ochilmaydi; nomsiz karta manzili tugma emas', async () => {
  const c = await person({ address: 'Qo‘yliq 3' });
  const bot = { label: 'home' as const, name: null, address: 'Uy A' };
  await service.saveFromBot(COMPANY, c.id, { ...bot, lat: 41.1, lng: 69.1 });
  await service.saveFromBot(COMPANY, c.id, { ...bot, lat: 41.2, lng: 69.2 });
  const named = await service.named(COMPANY, c.id);
  expect(named).toHaveLength(1);
  expect(named[0]).toMatchObject({ location: { lat: 41.2, lng: 69.2 } });
});

it('ulangan hisoblar: Telegram, tasdiqlangan Instagram; «Shu odammi?» — yo‘q', async () => {
  const c = await person({
    telegramChatId: '555',
    telegramUsername: 'kamola_n',
  });
  const requests = ds.getRepository(CustomerOrderRequest);
  for (const [name, check] of [
    ['kamola.uz', false],
    ['begona', true],
  ] as const)
    await requests.save(
      requests.create({
        companyId: COMPANY,
        source: 'instagram',
        status: 'pending',
        services: [],
        preferredWhen: 'agree',
        newCustomer: false,
        customerId: c.id,
        instagramUsername: name,
        customerMatchCheck: check,
      }),
    );
  expect(await customerLinks(ds.manager, COMPANY, c.id)).toEqual({
    telegram: { username: 'kamola_n' },
    instagram: ['kamola.uz'],
    appSeenAt: null,
  });
});
