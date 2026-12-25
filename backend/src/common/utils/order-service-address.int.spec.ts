import { DataSource } from 'typeorm';
import {
  orderPinSql,
  resolveOrderServiceLocation,
} from './order-service-address.util';

/**
 * Buyurtma nuqtasi qoidasi ikki joyda: haydovchi kartasi (TS) va marshrut,
 * masofa so'rovlari (SQL). Farq qilsa haydovchi bir joyni ko'rib, tizim
 * boshqa joygacha hisoblardi. Jadval kerak emas — qiymatlar so'rovning o'zida.
 */
describe('buyurtma nuqtasi: SQL va kod bir xil', () => {
  let ds: DataSource;
  beforeAll(async () => {
    ds = await new DataSource({
      type: 'postgres',
      host: process.env.DB_HOST ?? '127.0.0.1',
      port: Number(process.env.DB_PORT ?? 5433),
      username: process.env.DB_USERNAME ?? 'postgres',
      password: process.env.DB_PASSWORD ?? 'postgres',
      database: 'postgres',
    }).initialize();
  });
  afterAll(() => ds?.destroy());

  it.each([
    [null, null, 'Chilonzor 5'],
    ['', null, 'Chilonzor 5'],
    ['Chilonzor 5', null, 'Chilonzor 5'],
    [' chilonzor   5 ', null, 'Chilonzor 5'],
    ['Chilonzor 5 · 2-qavat', null, 'Chilonzor 5, 2-qavat'],
    ['Yunusobod 12', null, 'Chilonzor 5'],
    ['Yunusobod 12', '41.4', 'Chilonzor 5'],
    ['Yunusobod 12', null, null],
    [null, '41.4', null],
  ])('buyurtma «%s» (nuqta %s), karta «%s»', async (own, pin, card) => {
    const [row]: { lat: string | null }[] = await ds.query(
      `SELECT ${orderPinSql('lat')}::text AS lat
         FROM (SELECT $1::text AS service_address, $2::numeric AS service_location_lat) o,
              (SELECT $3::text AS address, 41.3::numeric AS location_lat) c`,
      [own, pin, card],
    );
    const ts = resolveOrderServiceLocation(
      {
        serviceAddress: own,
        serviceLocationLat: pin,
        serviceLocationLng: pin && '69.3',
      },
      { address: card, locationLat: '41.3', locationLng: '69.2' },
    );
    expect(row.lat).toBe(ts.locationLat);
  });
});
