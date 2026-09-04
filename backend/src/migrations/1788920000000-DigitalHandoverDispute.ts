import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Click/terminal farqi: REJECTED status, handover_rejected activity,
 * payment_discrepancy jarima turi.
 *
 * Synced DB da penalty_type ikki alohida enum bo‘lishi mumkin
 * (staff_liabilities_* va payroll_adjustments_*) — ikkalasiga ham qo‘shiladi.
 */
export class DigitalHandoverDispute1788920000000
  implements MigrationInterface
{
  name = 'DigitalHandoverDispute1788920000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."payments_status_enum"
        ADD VALUE IF NOT EXISTS 'rejected'
    `);
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'payment_handover_rejected'
    `);

    // Migratsiya yaratgan umumiy enum
    await queryRunner.query(`
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'staff_penalty_type_enum') THEN
          ALTER TYPE "public"."staff_penalty_type_enum"
            ADD VALUE IF NOT EXISTS 'payment_discrepancy';
        END IF;
      END $$
    `);
    // TypeORM synchronize — alohida enumlar
    await queryRunner.query(`
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'staff_liabilities_penalty_type_enum') THEN
          ALTER TYPE "public"."staff_liabilities_penalty_type_enum"
            ADD VALUE IF NOT EXISTS 'payment_discrepancy';
        END IF;
      END $$
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payroll_adjustments_penalty_type_enum') THEN
          ALTER TYPE "public"."payroll_adjustments_penalty_type_enum"
            ADD VALUE IF NOT EXISTS 'payment_discrepancy';
        END IF;
      END $$
    `);
  }

  public async down(): Promise<void> {
    // Enum qiymatlarini olib tashlash Postgres'da murakkab — qoldiriladi.
  }
}
