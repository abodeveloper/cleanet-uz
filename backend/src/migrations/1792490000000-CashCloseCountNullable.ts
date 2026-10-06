import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kun qayta ochilganda sanoq tozalanadi — ustun bo'sh bo'la oladi. Ilgari
 * eski sanoq qolib, yangi hisob bilan solishtirilar va yolg'on farq chiqardi.
 */
export class CashCloseCountNullable1792490000000 implements MigrationInterface {
  name = 'CashCloseCountNullable1792490000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE cash_close_records ALTER COLUMN counted_cash DROP NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE cash_close_records SET counted_cash = 0 WHERE counted_cash IS NULL`);
    await queryRunner.query(`ALTER TABLE cash_close_records ALTER COLUMN counted_cash SET NOT NULL`);
  }
}
