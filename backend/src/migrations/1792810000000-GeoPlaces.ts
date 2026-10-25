import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Joy nomi keshi (Nominatim) — ~100 m katak bo'yicha, korxonalararo umumiy. */
export class GeoPlaces1792810000000 implements MigrationInterface {
  name = 'GeoPlaces1792810000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "geo_places" (
        "lat_key" numeric(8,3) NOT NULL,
        "lng_key" numeric(8,3) NOT NULL,
        "name" character varying(160),
        "fetched_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        CONSTRAINT "PK_geo_places" PRIMARY KEY ("lat_key", "lng_key")
      )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "geo_places"`);
  }
}
