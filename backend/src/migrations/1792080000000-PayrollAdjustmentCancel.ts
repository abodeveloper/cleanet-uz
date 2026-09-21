import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mukofot/jarimani BEKOR QILISH (storno) — o'chirish o'rniga.
 *
 * Muhrlangan oydagi va tizim yozgan yozuv o'chirilmaydi: u tarixda qoladi
 * va qoldiqqa bekor qilingan kunda qaytadi. Bekor qilingan yozuv hech bir
 * yig'indiga kirmaydi (`cancelled_at IS NULL`).
 */
export class PayrollAdjustmentCancel1792080000000 implements MigrationInterface {
  name = 'PayrollAdjustmentCancel1792080000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_adjustments"
        ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMPTZ NULL,
        ADD COLUMN IF NOT EXISTS "cancelled_by_id" uuid NULL,
        ADD COLUMN IF NOT EXISTS "cancel_reason" text NULL
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'FK_payroll_adjustments_cancelled_by'
        ) THEN
          ALTER TABLE "payroll_adjustments"
            ADD CONSTRAINT "FK_payroll_adjustments_cancelled_by"
            FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE SET NULL;
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_adjustments"
        DROP CONSTRAINT IF EXISTS "FK_payroll_adjustments_cancelled_by"
    `);
    await queryRunner.query(`
      ALTER TABLE "payroll_adjustments"
        DROP COLUMN IF EXISTS "cancel_reason",
        DROP COLUMN IF EXISTS "cancelled_by_id",
        DROP COLUMN IF EXISTS "cancelled_at"
    `);
  }
}
