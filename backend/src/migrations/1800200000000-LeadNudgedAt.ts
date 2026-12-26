import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Jim qolgan mijozga yuborilgan BITTA eslatma payti (`LeadNudgeService`).
 * Ustun murojaatda: shu murojaatda ikkinchi marta yuborilmasin.
 */
export class LeadNudgedAt1800200000000 implements MigrationInterface {
  name = 'LeadNudgedAt1800200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests"
         ADD COLUMN IF NOT EXISTS "nudged_at" timestamptz`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "nudged_at"`,
    );
  }
}
