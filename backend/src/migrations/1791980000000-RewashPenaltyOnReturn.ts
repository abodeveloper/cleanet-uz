import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qayta yuvish jarimasi endi QAYTARISH PAYTIDA yoziladi.
 *
 * Ilgari u ish haqini yopishda hisoblanar va `penalty_payroll_id` bilan
 * belgilanardi. Shu sababli tizimda ikki xil jarima oqimi bor edi:
 * biri ish haqidan ushlanadigan, ikkinchisi hisobdan darrov ayiriladigan.
 * Endi hammasi `payroll_adjustments` orqali yuradi, ish haqini yopish esa
 * jarima ushlamaydi.
 *
 * `penalty_payroll_id` O'CHIRILMAYDI — yopilgan davrlarning jarimasi
 * o'sha bog'lanish bilan o'qiladi (tarix buzilmasin).
 */
export class RewashPenaltyOnReturn1791980000000 implements MigrationInterface {
  name = 'RewashPenaltyOnReturn1791980000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_item_work_logs"
        ADD COLUMN IF NOT EXISTS "penalty_adjustment_id" uuid
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "order_item_work_logs"
          ADD CONSTRAINT "fk_work_logs_penalty_adjustment"
          FOREIGN KEY ("penalty_adjustment_id")
          REFERENCES "payroll_adjustments"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_work_logs_penalty_adjustment"
        ON "order_item_work_logs" ("penalty_adjustment_id")
        WHERE "penalty_adjustment_id" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_work_logs_penalty_adjustment"
    `);
    await queryRunner.query(`
      ALTER TABLE "order_item_work_logs"
        DROP CONSTRAINT IF EXISTS "fk_work_logs_penalty_adjustment"
    `);
    await queryRunner.query(`
      ALTER TABLE "order_item_work_logs"
        DROP COLUMN IF EXISTS "penalty_adjustment_id"
    `);
  }
}
