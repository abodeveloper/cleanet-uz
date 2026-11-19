import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lead jarayoni (2026-11-19): mas'ul operator (navbatdan «Olish»), qo'lda
 * qo'yilgan toifa, bazadagi mijozga mos kelgan raqamni tasdiqlash belgisi.
 */
export class LeadPipeline1793480000000 implements MigrationInterface {
  name = 'LeadPipeline1793480000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "owner_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "owner_at" timestamptz`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "temperature" varchar(8)`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "customer_match_check" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_customer_order_requests_owner" ON "customer_order_requests" ("company_id", "owner_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_customer_order_requests_owner"`);
    for (const c of ['customer_match_check', 'temperature', 'owner_at', 'owner_id']) {
      await queryRunner.query(
        `ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "${c}"`,
      );
    }
  }
}
