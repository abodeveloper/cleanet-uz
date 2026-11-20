import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Bitta odamning murojaatlarini birlashtirish — `merged_into_id` (2026-11-20). */
export class RequestMerge1793540000000 implements MigrationInterface {
  name = 'RequestMerge1793540000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "merged_into_id" uuid`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "merged_into_id"`,
    );
  }
}
