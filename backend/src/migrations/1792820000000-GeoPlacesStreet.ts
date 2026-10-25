import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Joy nomi ko'cha darajasida («Ko'cha, mahalla, tuman»): katak ~100 m dan
 * ~55 m ga (4 xona kasr). Eski qisqa nomlar («Karmana, Karmana tumani»)
 * o'chiriladi — ular keyingi so'rovda yangi shaklda qayta olinadi.
 */
export class GeoPlacesStreet1792820000000 implements MigrationInterface {
  name = 'GeoPlacesStreet1792820000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "geo_places"`);
    await queryRunner.query(
      `ALTER TABLE "geo_places" ALTER COLUMN "lat_key" TYPE numeric(9,4), ALTER COLUMN "lng_key" TYPE numeric(9,4)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "geo_places"`);
    await queryRunner.query(
      `ALTER TABLE "geo_places" ALTER COLUMN "lat_key" TYPE numeric(8,3), ALTER COLUMN "lng_key" TYPE numeric(8,3)`,
    );
  }
}
