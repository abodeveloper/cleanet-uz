import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 1) Manzil qidiruv keshi — server geokod (Nominatim proxy).
 * 2) Mijoz orientiri — `address_details` (qavat, eshik, yorug‘lik…).
 */
export class GeoSearchAndAddressDetails1792840000000
  implements MigrationInterface
{
  name = 'GeoSearchAndAddressDetails1792840000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "geo_search_cache" (
        "query_key" character varying(200) NOT NULL,
        "results" jsonb NOT NULL,
        "fetched_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        CONSTRAINT "PK_geo_search_cache" PRIMARY KEY ("query_key")
      )`);

    await queryRunner.query(`
      ALTER TABLE "customers"
      ADD COLUMN IF NOT EXISTS "address_details" character varying(255)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customers" DROP COLUMN IF EXISTS "address_details"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "geo_search_cache"`);
  }
}
