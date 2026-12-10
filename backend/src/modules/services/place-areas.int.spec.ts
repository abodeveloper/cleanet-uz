import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { Service } from '../../entities/service.entity';
import { OrderLifecycleStatus, ServiceUnitType } from '../../common/enums';
import {
  AREA_NOT_ASKED,
  DEFAULT_AREA_ID,
  areaForLine,
  areasForLine,
} from '../../common/settings/place-areas';
import { ItemAreaOrphans1797600000000 } from '../../migrations/1797600000000-ItemAreaOrphans';
import { PlaceAreasService } from './place-areas.service';
import { WashLinesService } from './wash-lines.service';

/**
 * Sexdagi joy hududlari: «Umumiy» — korxonaning hozirgi sozlamasi, qolganlari
 * `place_areas` da; bo'lim har bosqichda hudud tanlaydi yoki «so'ralmaydi».
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_place_areas`,
};
const COMPANY = '99999999-5555-4999-8999-999999999999';
let ds: DataSource;
let areas: PlaceAreasService;
let lines: WashLinesService;
const tenant = { requireCompanyId: () => COMPANY } as never;
const audit = { record: () => Promise.resolve() } as never;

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
  areas = new PlaceAreasService(ds.getRepository(Company), tenant, audit);
  lines = new WashLinesService(ds.getRepository(Service), tenant, audit);
}, 60000);

afterAll(() => ds?.destroy());
beforeEach(async () => {
  for (const entity of [OrderItem, Order, Service, Customer]) {
    await ds.getRepository(entity).delete({ companyId: COMPANY });
  }
  await ds.getRepository(Company).delete({ id: COMPANY });
  await ds.getRepository(Company).save({
    id: COMPANY,
    name: 'A',
    fieldRules: { drying_location: 'optional' },
    dryingLocations: { mode: 'linear', rows: 3, columns: 1, express: [] },
  });
});

const company = () =>
  ds.getRepository(Company).findOneByOrFail({ id: COMPANY });

it('boshida har bosqichda faqat «Umumiy» — hozirgi sozlama', async () => {
  const view = await areas.overview();
  expect(view.stages.drying).toEqual([
    expect.objectContaining({
      id: DEFAULT_AREA_ID,
      isDefault: true,
      mode: 'optional',
      layout: expect.objectContaining({ rows: 3 }),
    }),
  ]);
  expect(view.stages.intake[0].mode).toBe('required');
});

it('«Umumiy» tahriri korxona ustunlariga yoziladi', async () => {
  await areas.saveArea('drying', DEFAULT_AREA_ID, {
    mode: 'required',
    layout: { rows: 5, express: ['B'] },
  });
  const row = await company();
  expect(row.fieldRules.drying_location).toBe('required');
  expect(row.dryingLocations).toMatchObject({ rows: 5, express: ['B'] });
  expect(row.placeAreas).toEqual({});
  await expect(areas.removeArea('drying', DEFAULT_AREA_ID)).rejects.toThrow(
    'o‘chirilmaydi',
  );
});

it('hudud qo‘shiladi, bo‘lim tanlaydi; o‘chsa bo‘lim «Umumiy»ga qaytadi', async () => {
  const first = await areas.saveArea('drying', null, {
    name: 'Rotor quritish',
    mode: 'required',
    layout: { rows: 6, express: ['A'] },
  });
  const rotorDry = first.stages.drying[1];
  expect(rotorDry).toMatchObject({ name: 'Rotor quritish', isDefault: false });
  await expect(
    areas.saveArea('drying', null, {
      name: ' rotor  QURITISH ',
      mode: 'optional',
      layout: {},
    }),
  ).rejects.toThrow('Bu nom band');
  await expect(
    areas.saveArea('nope', null, { name: 'X', mode: 'off', layout: {} }),
  ).rejects.toThrow('Bunday bosqich yo‘q');

  const created = await lines.save(null, { name: 'Rotor', categoryKeys: [] });
  const rotor = created.lines[0].id;
  await expect(
    areas.setLinePlaces(rotor, { places: { drying: 'gone' } }),
  ).rejects.toThrow('Joy topilmadi');
  const set = await areas.setLinePlaces(rotor, {
    places: { drying: rotorDry.id, rack: AREA_NOT_ASKED },
  });
  expect(set.lines[0]).toEqual({
    id: rotor,
    name: 'Rotor',
    // Quritish/javon — ro'yxat (bo'lim bir nechta joy belgilay oladi).
    places: {
      intake: DEFAULT_AREA_ID,
      drying: [rotorDry.id],
      rack: [AREA_NOT_ASKED],
    },
  });
  expect(set.stages.drying[1].lineIds).toEqual([rotor]);

  // Bo'lim nomi o'zgarsa tanlov yo'qolmaydi.
  await lines.save(rotor, { name: 'Rotor 2', categoryKeys: [] });
  let row = await company();
  const line = row.washLines.find((l) => l.id === rotor)!;
  expect(line).toMatchObject({ name: 'Rotor 2' });
  expect(areaForLine('drying', row, line)?.name).toBe('Rotor quritish');
  expect(areaForLine('rack', row, line)).toBeNull();

  await areas.removeArea('drying', rotorDry.id);
  row = await company();
  const after = row.washLines.find((l) => l.id === rotor)!;
  expect(after.places).toEqual({ rack: [AREA_NOT_ASKED] });
  expect(areaForLine('drying', row, after)?.id).toBe(DEFAULT_AREA_ID);
});

it('joy nomlari «Umumiy» ustunlarida saqlanadi; qabul va javonda ham nom almashadi', async () => {
  // Har bosqichda nomni o'zgartirish so'rovi xatosiz ishlaydi (buyumsiz ham).
  for (const stage of ['intake', 'drying', 'rack'] as const) {
    await areas.saveArea(stage, DEFAULT_AREA_ID, {
      mode: 'optional',
      layout: { mode: 'linear', rows: 2, columns: 1, names: ['Hovli', ''] },
    });
    await areas.saveArea(stage, DEFAULT_AREA_ID, {
      mode: 'optional',
      layout: { mode: 'linear', rows: 2, columns: 1, names: ['', 'Chap'] },
    });
  }
  const row = await company();
  expect(row.packagingRacks).toMatchObject({ names: ['', 'Chap'] });
  expect(row.intakeLocations).toMatchObject({ names: ['', 'Chap'] });
  expect(row.dryingLocations).toMatchObject({ names: ['', 'Chap'] });
});

/* ------------------------------------------------------------------ */
/* Joy nomi o'zgarsa ichidagi buyumlar ham ko'chadi (`renameSlots`)     */
/* ------------------------------------------------------------------ */

const S = OrderLifecycleStatus;
let shortSeq = 0;

/** Mijoz + xizmat + buyurtma; buyumlar `item()` bilan. */
async function seedOrder(orderFields: Partial<Order> = {}) {
  const customer = await ds.getRepository(Customer).save(
    ds.getRepository(Customer).create({
      companyId: COMPANY,
      fullName: 'Mijoz',
      phoneNumber: '+998911111111',
    }),
  );
  const service = await ds.getRepository(Service).save(
    ds.getRepository(Service).create({
      companyId: COMPANY,
      name: 'Gilam',
      pricePerUnit: '10000.00',
      unitType: ServiceUnitType.SQ_METER,
    }),
  );
  const order = await ds.getRepository(Order).save(
    ds.getRepository(Order).create({
      companyId: COMPANY,
      orderNumber: 1,
      customerId: customer.id,
      status: S.QUEUED,
      ...orderFields,
    }),
  );
  const item = (fields: Partial<OrderItem>) =>
    ds.getRepository(OrderItem).save(
      ds.getRepository(OrderItem).create({
        companyId: COMPANY,
        orderId: order.id,
        serviceId: service.id,
        shortId: `T-${++shortSeq}`,
        ...fields,
      }),
    );
  return { order, item };
}

const reload = (id: string) =>
  ds.getRepository(OrderItem).findOneByOrFail({ id });
const linear = (rows: number, names?: string[]) => ({
  mode: 'linear' as const,
  rows,
  columns: 1,
  ...(names ? { names } : {}),
});

describe('renameSlots — quritish', () => {
  it('harfga nom berilsa, shu joydagi buyum nomga o‘tadi (registr farq qilmaydi)', async () => {
    const { item } = await seedOrder();
    const atA = await item({ itemStatus: S.WASHED, dryingLocation: 'a' });
    const atB = await item({ itemStatus: S.WASHED, dryingLocation: 'B' });
    await areas.saveArea('drying', DEFAULT_AREA_ID, {
      mode: 'optional',
      layout: linear(3, ['Hovli', '', '']),
    });
    expect((await reload(atA.id)).dryingLocation).toBe('Hovli');
    expect((await reload(atB.id)).dryingLocation).toBe('B');
  });

  it('A ↔ B almashsa buyumlar zanjirlanmasdan almashadi', async () => {
    await areas.saveArea('drying', DEFAULT_AREA_ID, {
      mode: 'optional',
      layout: linear(2, ['Oldi', 'Orqa']),
    });
    const { item } = await seedOrder();
    const front = await item({ itemStatus: S.WASHED, dryingLocation: 'Oldi' });
    const back = await item({ itemStatus: S.WASHED, dryingLocation: ' orqa ' });
    await areas.saveArea('drying', DEFAULT_AREA_ID, {
      mode: 'optional',
      layout: linear(2, ['Orqa', 'Oldi']),
    });
    expect((await reload(front.id)).dryingLocation).toBe('Orqa');
    expect((await reload(back.id)).dryingLocation).toBe('Oldi');
  });

  it('nom olib tashlansa harfga qaytadi; quritishdan o‘tgan buyum (tarix) tegilmaydi', async () => {
    await areas.saveArea('drying', DEFAULT_AREA_ID, {
      mode: 'optional',
      layout: linear(2, ['Hovli', '']),
    });
    const { item } = await seedOrder();
    const drying = await item({
      itemStatus: S.WASHED,
      dryingLocation: 'Hovli',
    });
    const packed = await item({
      itemStatus: S.PACKAGED,
      dryingLocation: 'Hovli',
    });
    const done = await item({
      itemStatus: S.COMPLETED,
      dryingLocation: 'Hovli',
    });
    await areas.saveArea('drying', DEFAULT_AREA_ID, {
      mode: 'optional',
      layout: linear(2),
    });
    expect((await reload(drying.id)).dryingLocation).toBe('A');
    expect((await reload(packed.id)).dryingLocation).toBe('Hovli');
    expect((await reload(done.id)).dryingLocation).toBe('Hovli');
  });

  it('joylar soni kamaysa sxemadan chiqqan joydagi buyum o‘z kodida qoladi', async () => {
    const { item } = await seedOrder();
    const atC = await item({ itemStatus: S.WASHED, dryingLocation: 'C' });
    await areas.saveArea('drying', DEFAULT_AREA_ID, {
      mode: 'optional',
      layout: linear(2, ['Hovli', '']),
    });
    expect((await reload(atC.id)).dryingLocation).toBe('C');
  });

  it('faqat o‘sha hudud buyumlari: «Umumiy»dagi bir xil kod tegilmaydi', async () => {
    const view = await areas.saveArea('drying', null, {
      name: 'Rotor quritish',
      mode: 'optional',
      layout: linear(2),
    });
    const rotor = view.stages.drying[1].id;
    const { item } = await seedOrder();
    const inDefault = await item({ itemStatus: S.WASHED, dryingLocation: 'A' });
    const inRotor = await item({
      itemStatus: S.WASHED,
      dryingLocation: 'A',
      dryingAreaId: rotor,
    });
    await areas.saveArea('drying', rotor, {
      name: 'Rotor quritish',
      mode: 'optional',
      layout: linear(2, ['Ustki', '']),
    });
    expect((await reload(inDefault.id)).dryingLocation).toBe('A');
    expect((await reload(inRotor.id)).dryingLocation).toBe('Ustki');

    // «Umumiy» nomi o'zgarsa — Rotordagi «A» tegilmaydi.
    await areas.saveArea('drying', DEFAULT_AREA_ID, {
      mode: 'optional',
      layout: linear(3, ['Pastki', '', '']),
    });
    expect((await reload(inDefault.id)).dryingLocation).toBe('Pastki');
    expect((await reload(inRotor.id)).dryingLocation).toBe('Ustki');
  });

  it('boshqa korxonaning buyumi tegilmaydi', async () => {
    const OTHER = '99999999-5555-4999-8999-999999999998';
    await ds.getRepository(OrderItem).delete({ companyId: OTHER });
    await ds.getRepository(Order).delete({ companyId: OTHER });
    await ds.getRepository(Service).delete({ companyId: OTHER });
    await ds.getRepository(Customer).delete({ companyId: OTHER });
    await ds.getRepository(Company).delete({ id: OTHER });
    await ds.getRepository(Company).save({ id: OTHER, name: 'B' });
    const customer = await ds.getRepository(Customer).save(
      ds.getRepository(Customer).create({
        companyId: OTHER,
        fullName: 'Boshqa',
        phoneNumber: '+998922222222',
      }),
    );
    const service = await ds.getRepository(Service).save(
      ds.getRepository(Service).create({
        companyId: OTHER,
        name: 'Gilam',
        pricePerUnit: '1.00',
        unitType: ServiceUnitType.SQ_METER,
      }),
    );
    const order = await ds.getRepository(Order).save(
      ds.getRepository(Order).create({
        companyId: OTHER,
        orderNumber: 1,
        customerId: customer.id,
      }),
    );
    const foreign = await ds.getRepository(OrderItem).save(
      ds.getRepository(OrderItem).create({
        companyId: OTHER,
        orderId: order.id,
        serviceId: service.id,
        shortId: 'X-1',
        itemStatus: S.WASHED,
        dryingLocation: 'A',
      }),
    );
    await areas.saveArea('drying', DEFAULT_AREA_ID, {
      mode: 'optional',
      layout: linear(3, ['Hovli', '', '']),
    });
    expect((await reload(foreign.id)).dryingLocation).toBe('A');
  });
});

describe('renameSlots — javon', () => {
  it('matritsada nom javondagi buyumlarga o‘tadi, hali javonga yetmagani tegilmaydi', async () => {
    const { item } = await seedOrder();
    const placed = [
      S.PACKAGING,
      S.PACKAGED,
      S.PENDING_STORAGE,
      S.READY_FOR_DELIVERY,
    ];
    const onRack = await Promise.all(
      placed.map((itemStatus) => item({ itemStatus, rackNumber: 'a1' })),
    );
    const washed = await item({ itemStatus: S.WASHED, rackNumber: 'A1' });
    const otherSlot = await item({ itemStatus: S.PACKAGED, rackNumber: 'A2' });
    await areas.saveArea('rack', DEFAULT_AREA_ID, {
      mode: 'optional',
      layout: { mode: 'grid', rows: 2, columns: 2 },
    });
    await areas.saveArea('rack', DEFAULT_AREA_ID, {
      mode: 'optional',
      layout: {
        mode: 'grid',
        rows: 2,
        columns: 2,
        names: ['Chap', '', '', ''],
      },
    });
    for (const i of onRack)
      expect((await reload(i.id)).rackNumber).toBe('Chap');
    expect((await reload(washed.id)).rackNumber).toBe('A1');
    expect((await reload(otherSlot.id)).rackNumber).toBe('A2');
  });

  it('sozlanmagan javon (erkin matn) sozlansa yozuvlar ko‘chirilmaydi', async () => {
    const { item } = await seedOrder();
    const typed = await item({ itemStatus: S.PACKAGED, rackNumber: 'a1' });
    await areas.saveArea('rack', DEFAULT_AREA_ID, {
      mode: 'optional',
      layout: {
        mode: 'grid',
        rows: 2,
        columns: 2,
        names: ['Chap', '', '', ''],
      },
    });
    // Eski sxema yo'q edi — qaysi joy qaysi ekanini bilib bo'lmaydi.
    expect((await reload(typed.id)).rackNumber).toBe('a1');
  });

  it('alohida javon hududi faqat o‘z buyumlarini ko‘chiradi', async () => {
    const view = await areas.saveArea('rack', null, {
      name: 'Parda javoni',
      mode: 'optional',
      layout: linear(2),
    });
    const curtains = view.stages.rack[1].id;
    const { item } = await seedOrder();
    const mine = await item({
      itemStatus: S.PACKAGED,
      rackNumber: 'B',
      rackAreaId: curtains,
    });
    const general = await item({ itemStatus: S.PACKAGED, rackNumber: 'B' });
    await areas.saveArea('rack', curtains, {
      name: 'Parda javoni',
      mode: 'optional',
      layout: linear(2, ['', 'Yuqori']),
    });
    expect((await reload(mine.id)).rackNumber).toBe('Yuqori');
    expect((await reload(general.id)).rackNumber).toBe('B');
  });
});

describe('renameSlots — qabul', () => {
  beforeEach(() =>
    areas.saveArea('intake', DEFAULT_AREA_ID, {
      mode: 'optional',
      layout: linear(2),
    }),
  );

  it('buyumning o‘z joyi ham, buyurtmadagi joy ham yangi nomga o‘tadi', async () => {
    const { order, item } = await seedOrder({ intakeLocation: 'A' });
    const byOrder = await item({ itemStatus: S.QUEUED, intakeLocation: null });
    const own = await item({ itemStatus: S.WASHING, intakeLocation: 'A' });
    const washed = await item({ itemStatus: S.WASHED, intakeLocation: 'A' });
    await areas.saveArea('intake', DEFAULT_AREA_ID, {
      mode: 'optional',
      layout: linear(2, ['Eshik', '']),
    });
    const after = await ds
      .getRepository(Order)
      .findOneByOrFail({ id: order.id });
    expect(after.intakeLocation).toBe('Eshik');
    expect((await reload(byOrder.id)).intakeLocation).toBeNull();
    expect((await reload(own.id)).intakeLocation).toBe('Eshik');
    // Qabuldan o'tgan — tarix.
    expect((await reload(washed.id)).intakeLocation).toBe('A');
  });

  it('buyurtmaning qabulda turgan buyumi qolmagan bo‘lsa buyurtma joyi tegilmaydi', async () => {
    const { order, item } = await seedOrder({ intakeLocation: 'A' });
    await item({ itemStatus: S.WASHED, intakeLocation: null });
    await item({ itemStatus: S.QUEUED, intakeLocation: 'B' });
    await areas.saveArea('intake', DEFAULT_AREA_ID, {
      mode: 'optional',
      layout: linear(2, ['Eshik', '']),
    });
    const after = await ds
      .getRepository(Order)
      .findOneByOrFail({ id: order.id });
    expect(after.intakeLocation).toBe('A');
  });

  it('alohida qabul hududi: buyurtma joyi faqat o‘sha hudud buyumi bo‘lsa ko‘chadi', async () => {
    const view = await areas.saveArea('intake', null, {
      name: 'Rotor yoni',
      mode: 'optional',
      layout: linear(2),
    });
    const rotor = view.stages.intake[1].id;
    const first = await seedOrder({ intakeLocation: 'A' });
    // Buyurtma «Umumiy»da kutmoqda — Rotor hududi nomi uni ko'chirmaydi.
    await first.item({ itemStatus: S.QUEUED, intakeLocation: null });
    const own = await first.item({
      itemStatus: S.QUEUED,
      intakeLocation: 'A',
      intakeAreaId: rotor,
    });
    await areas.saveArea('intake', rotor, {
      name: 'Rotor yoni',
      mode: 'optional',
      layout: linear(2, ['Rotor A', '']),
    });
    const order = await ds
      .getRepository(Order)
      .findOneByOrFail({ id: first.order.id });
    expect(order.intakeLocation).toBe('A');
    expect((await reload(own.id)).intakeLocation).toBe('Rotor A');
  });
});

/* ------------------------------------------------------------------ */
/* Bir nechta joy, o'chirib qo'yish, chegaralar                         */
/* ------------------------------------------------------------------ */

async function addArea(stage: 'intake' | 'drying' | 'rack', name: string) {
  const view = await areas.saveArea(stage, null, {
    name,
    mode: 'optional',
    layout: linear(2),
  });
  return view.stages[stage].find((a) => a.name === name)!.id;
}
async function addLine(name: string) {
  const view = await lines.save(null, { name, categoryKeys: [] });
  return view.lines.find((l) => l.name === name)!.id;
}
const lineRow = async (id: string) =>
  (await company()).washLines.find((l) => l.id === id)!;

describe('bir nechta joy', () => {
  it('quritishda tartib saqlanadi; joy o‘chsa qolganlari qoladi', async () => {
    const inner = await addArea('drying', 'Ichki');
    const outer = await addArea('drying', 'Tashqi');
    const line = await addLine('Gilam');
    const view = await areas.setLinePlaces(line, {
      places: { drying: [outer, inner, outer] },
    });
    expect(view.lines[0].places.drying).toEqual([outer, inner]);
    expect(view.stages.drying.find((a) => a.id === inner)!.lineIds).toEqual([
      line,
    ]);
    const row = await company();
    expect(
      areasForLine('drying', row, await lineRow(line))!.map((a) => a.name),
    ).toEqual(['Tashqi', 'Ichki']);

    await areas.removeArea('drying', outer);
    expect((await lineRow(line)).places).toEqual({ drying: [inner] });
    await areas.removeArea('drying', inner);
    expect((await lineRow(line)).places).toEqual({});
    expect(
      areaForLine('drying', await company(), await lineRow(line))?.id,
    ).toBe(DEFAULT_AREA_ID);
  });

  it('«Umumiy» + alohida joy birga tanlanadi; «so‘ralmaydi» yolg‘iz qoladi', async () => {
    const rack = await addArea('rack', 'Parda javoni');
    const line = await addLine('Parda');
    let view = await areas.setLinePlaces(line, {
      places: { rack: [DEFAULT_AREA_ID, rack] },
    });
    expect(view.lines[0].places.rack).toEqual([DEFAULT_AREA_ID, rack]);
    expect(view.stages.rack[0].lineIds).toEqual([line]);

    view = await areas.setLinePlaces(line, {
      places: { rack: [rack, AREA_NOT_ASKED] },
    });
    expect(view.lines[0].places.rack).toEqual([AREA_NOT_ASKED]);
    expect(
      areasForLine('rack', await company(), await lineRow(line)),
    ).toBeNull();
  });

  it('qabulda bitta joy: ikkitasi rad, bo‘sh ro‘yxat rad', async () => {
    const side = await addArea('intake', 'Yon');
    const line = await addLine('Parda');
    await expect(
      areas.setLinePlaces(line, {
        places: { intake: [side, DEFAULT_AREA_ID] },
      }),
    ).rejects.toThrow('Qabulda bitta joy tanlanadi');
    await expect(
      areas.setLinePlaces(line, { places: { drying: [] } }),
    ).rejects.toThrow('Joyni tanlang');
    // Boshqa bosqichning hududi bu bosqichda tanilmaydi.
    await expect(
      areas.setLinePlaces(line, { places: { drying: side } }),
    ).rejects.toThrow('Joy topilmadi');
    const view = await areas.setLinePlaces(line, { places: { intake: side } });
    expect(view.lines[0].places.intake).toBe(side);
    expect(view.stages.intake[1].lineIds).toEqual([line]);
  });

  it('har bo‘lim o‘z joyini, ikkisi umumiy joyni ulashadi', async () => {
    const shared = await addArea('drying', 'Hovli');
    const own = await addArea('drying', 'Rotor xonasi');
    const carpet = await addLine('Gilam');
    const curtain = await addLine('Parda');
    await areas.setLinePlaces(carpet, { places: { drying: [own, shared] } });
    const view = await areas.setLinePlaces(curtain, {
      places: { drying: [shared] },
    });
    const byId = (id: string) => view.stages.drying.find((a) => a.id === id)!;
    expect(byId(shared).lineIds.sort()).toEqual([carpet, curtain].sort());
    expect(byId(own).lineIds).toEqual([carpet]);
    expect(byId(DEFAULT_AREA_ID).lineIds).toEqual([]);
  });

  it('noma’lum bo‘lim — xato', async () => {
    await expect(
      areas.setLinePlaces('99999999-0000-4999-8999-000000000000', {
        places: { drying: DEFAULT_AREA_ID },
      }),
    ).rejects.toThrow('Bo‘lim topilmadi');
  });
});

describe('joy o‘chirilsa ichidagi buyumlar', () => {
  it('«Umumiy»ga o‘tadi; boshqa hudud va bosqich tegilmaydi', async () => {
    const rotor = await addArea('drying', 'Rotor quritish');
    const other = await addArea('drying', 'Hovli');
    const rack = await addArea('rack', 'Rotor quritish');
    const { item } = await seedOrder();
    const inRotor = await item({
      itemStatus: S.WASHED,
      dryingLocation: 'B',
      dryingAreaId: rotor,
    });
    const inOther = await item({
      itemStatus: S.WASHED,
      dryingLocation: 'A',
      dryingAreaId: other,
    });
    const onRack = await item({
      itemStatus: S.PACKAGED,
      rackNumber: 'A',
      rackAreaId: rack,
    });
    await areas.removeArea('drying', rotor);
    expect(await reload(inRotor.id)).toMatchObject({
      dryingAreaId: null,
      dryingLocation: 'B',
    });
    expect((await reload(inOther.id)).dryingAreaId).toBe(other);
    expect((await reload(onRack.id)).rackAreaId).toBe(rack);
  });

  it('migratsiya avval qolgan yetim yozuvlarni «Umumiy»ga o‘tkazadi', async () => {
    const kept = await addArea('intake', 'Rotor yoni');
    const { item } = await seedOrder();
    const orphan = await item({
      itemStatus: S.QUEUED,
      intakeLocation: 'A',
      intakeAreaId: 'deleted-area',
      dryingAreaId: 'deleted-too',
    });
    const fine = await item({ itemStatus: S.QUEUED, intakeAreaId: kept });
    const runner = ds.createQueryRunner();
    try {
      await new ItemAreaOrphans1797600000000().up(runner);
    } finally {
      await runner.release();
    }
    expect(await reload(orphan.id)).toMatchObject({
      intakeAreaId: null,
      dryingAreaId: null,
      intakeLocation: 'A',
    });
    expect((await reload(fine.id)).intakeAreaId).toBe(kept);
  });
});

describe('joyni o‘chirib qo‘yish', () => {
  it('belgisi saqlanadi, o‘qishda tashlanadi; qayta yoqilsa yana ishlaydi', async () => {
    const winter = await addArea('drying', 'Qishki');
    const summer = await addArea('drying', 'Yozgi');
    const line = await addLine('Gilam');
    await areas.setLinePlaces(line, { places: { drying: [winter, summer] } });

    let view = await areas.saveArea('drying', winter, {
      name: 'Qishki',
      mode: 'optional',
      layout: linear(2),
      active: false,
    });
    expect(view.stages.drying.find((a) => a.id === winter)).toMatchObject({
      active: false,
      lineIds: [line],
    });
    expect((await lineRow(line)).places?.drying).toEqual([winter, summer]);
    expect(
      areasForLine('drying', await company(), await lineRow(line))!.map(
        (a) => a.id,
      ),
    ).toEqual([summer]);

    // Tahrirda `active` yuborilmasa holati o'zgarmaydi.
    await areas.saveArea('drying', winter, {
      name: 'Qishki quritish',
      mode: 'required',
      layout: linear(3),
    });
    view = await areas.overview();
    expect(view.stages.drying.find((a) => a.id === winter)!.active).toBe(false);

    // Ikkinchisi ham o'chsa — «Umumiy» (bo'lim joysiz qolmaydi).
    await areas.saveArea('drying', summer, {
      name: 'Yozgi',
      mode: 'optional',
      layout: linear(2),
      active: false,
    });
    expect(
      areasForLine('drying', await company(), await lineRow(line))!.map(
        (a) => a.id,
      ),
    ).toEqual([DEFAULT_AREA_ID]);

    await areas.saveArea('drying', winter, {
      name: 'Qishki quritish',
      mode: 'required',
      layout: linear(3),
      active: true,
    });
    const back = areasForLine('drying', await company(), await lineRow(line))!;
    expect(back.map((a) => [a.id, a.mode])).toEqual([[winter, 'required']]);
  });

  it('o‘chirilgan joyni hali ham tanlash mumkin (oldindan belgilab qo‘yish)', async () => {
    const winter = await addArea('rack', 'Qishki javon');
    await areas.saveArea('rack', winter, {
      name: 'Qishki javon',
      mode: 'optional',
      layout: linear(2),
      active: false,
    });
    const line = await addLine('Gilam');
    const view = await areas.setLinePlaces(line, {
      places: { rack: [winter] },
    });
    expect(view.lines[0].places.rack).toEqual([winter]);
    expect(areaForLine('rack', await company(), await lineRow(line))?.id).toBe(
      DEFAULT_AREA_ID,
    );
  });
});

describe('chegaralar', () => {
  it('bosqichda ko‘pi bilan 10 ta joy; boshqa bosqich alohida sanaladi', async () => {
    for (let i = 1; i <= 10; i += 1) await addArea('drying', `Joy ${i}`);
    await expect(addArea('drying', 'Joy 11')).rejects.toThrow('10 ta joy');
    await expect(addArea('rack', 'Joy 11')).resolves.toBeTruthy();
  });

  it('«Umumiy» nomi band; bo‘sh nom rad; noma’lum id — topilmadi', async () => {
    await expect(addArea('drying', ' UMUMIY ')).rejects.toThrow('Bu nom band');
    await expect(addArea('drying', '   ')).rejects.toThrow('Nomini kiriting');
    await expect(
      areas.saveArea('drying', 'missing', {
        name: 'X',
        mode: 'off',
        layout: {},
      }),
    ).rejects.toThrow('Joy topilmadi');
    await expect(areas.removeArea('rack', 'missing')).rejects.toThrow(
      'Joy topilmadi',
    );
  });

  it('bir xil nom boshqa bosqichda ruxsat; o‘z nomini saqlash band emas', async () => {
    const dry = await addArea('drying', 'Rotor');
    await expect(addArea('rack', 'Rotor')).resolves.toBeTruthy();
    await expect(
      areas.saveArea('drying', dry, {
        name: 'rotor',
        mode: 'required',
        layout: linear(2),
      }),
    ).resolves.toBeTruthy();
  });
});
