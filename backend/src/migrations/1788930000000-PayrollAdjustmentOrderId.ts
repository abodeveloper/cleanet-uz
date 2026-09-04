import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Click/terminal farqi jarimasini buyurtmaga bog‘lash.
 * Eski yozuvlar — payment_handover_rejected jurnalidan backfill.
 */
export class PayrollAdjustmentOrderId1788930000000
  implements MigrationInterface
{
  name = 'PayrollAdjustmentOrderId1788930000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_adjustments"
        ADD COLUMN IF NOT EXISTS "order_id" uuid
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "payroll_adjustments"
          ADD CONSTRAINT "FK_payroll_adjustments_order_id"
          FOREIGN KEY ("order_id") REFERENCES "orders"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      UPDATE payroll_adjustments a
      SET
        order_id = l.order_id,
        payment_id = COALESCE(
          a.payment_id,
          NULLIF(l.metadata->>'paymentId', '')::uuid
        )
      FROM order_activity_logs l
      WHERE a.order_id IS NULL
        AND a.penalty_type = 'payment_discrepancy'
        AND l.activity_type = 'payment_handover_rejected'
        AND l.metadata->>'adjustmentId' = a.id::text
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_adjustments"
        DROP CONSTRAINT IF EXISTS "FK_payroll_adjustments_order_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "payroll_adjustments"
        DROP COLUMN IF EXISTS "order_id"
    `);
  }
}
