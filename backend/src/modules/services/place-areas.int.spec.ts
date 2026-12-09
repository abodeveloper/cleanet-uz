import { join } from 'path';
import { DataSource } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { Service } from '../../entities/service.entity';
import {
  AREA_NOT_ASKED,
  DEFAULT_AREA_ID,
  areaForLine,
} from '../../common/settings/place-areas';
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
