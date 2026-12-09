import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sexdagi joy hududlari («Umumiy»dan tashqari): `{ intake: [], drying: [],
 * rack: [] }`. Bo'limning tanlovi `wash_lines` ichida (`places`), u allaqachon
 * JSONB — ustun kerak emas.
 */
export class PlaceAreas1797100000000 implements MigrationInterface {
  name = 'PlaceAreas1797100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "place_areas" jsonb NOT NULL DEFAULT '{}'::jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "place_areas"`,
    );
  }
}
