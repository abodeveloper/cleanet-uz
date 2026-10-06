import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Jarima qaysi KUN YOPISHDAGI kamomad uchun yozilgani. Bog'lanishsiz
 * yopishlar tarixidagi «undirilgan» ustuni hisoblanmasdi va jarima bilan
 * kamomadni faqat izoh matni bog'lardi.
 */
export class AdjustmentCashClose1792480000000 implements MigrationInterface {
  name = 'AdjustmentCashClose1792480000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE payroll_adjustments ADD COLUMN IF NOT EXISTS cash_close_id uuid`,
    );
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_payroll_adjustments_cash_close"
          ON payroll_adjustments (cash_close_id)
       WHERE cash_close_id IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_payroll_adjustments_cash_close"`);
    await queryRunner.query(`ALTER TABLE payroll_adjustments DROP COLUMN IF EXISTS cash_close_id`);
  }
}
