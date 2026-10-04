import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kunlik kassa yopish — KASSA bo'yicha. Ilgari korxona bo'yicha bitta
 * yozuv edi (`UNIQUE (company_id, business_date)`): ikki kassirning puli
 * bitta sanoqqa aralashib, kamomad kimniki ekani bilinmasdi.
 *
 * Eski yozuvlar tegilmaydi (`place_id` null = «Asosiy kassa»). Unikallik
 * ikki qismli indeksga bo'linadi: eski yozuvlar uchun kun bo'yicha, yangilari
 * uchun kun + kassa bo'yicha.
 */
export class CashClosePerPlace1792340000000 implements MigrationInterface {
  name = 'CashClosePerPlace1792340000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "cash_close_records" ADD COLUMN IF NOT EXISTS "place_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_close_records" DROP CONSTRAINT IF EXISTS "UQ_57b49b65053b59777a82710f51c"`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_cash_close_records_company_date_legacy" ON "cash_close_records" ("company_id", "business_date") WHERE "place_id" IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_cash_close_records_company_date_place" ON "cash_close_records" ("company_id", "business_date", "place_id") WHERE "place_id" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_cash_close_records_company_date_place"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_cash_close_records_company_date_legacy"`);
    await queryRunner.query(`ALTER TABLE "cash_close_records" DROP COLUMN IF EXISTS "place_id"`);
    await queryRunner.query(
      `ALTER TABLE "cash_close_records" ADD CONSTRAINT "UQ_57b49b65053b59777a82710f51c" UNIQUE ("company_id", "business_date")`,
    );
  }
}
