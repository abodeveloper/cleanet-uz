import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Buyurtma tarixini nazorat jurnallaridan ajratamiz.
 *
 * Ilgari `audit_retention_days` (standart 365) bitta slayder bilan xavfsizlik
 * jurnalini ham, buyurtma tarixini ham o'chirardi. Buyurtma tarixi esa nizoda
 * dalil — standart qiymat endi 0, ya'ni «o'chirilmasin».
 */
export class OrderHistoryRetention1786900000000 implements MigrationInterface {
  name = 'OrderHistoryRetention1786900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "order_history_retention_days" INTEGER NOT NULL DEFAULT 0
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "order_history_retention_days"
    `);
  }
}
