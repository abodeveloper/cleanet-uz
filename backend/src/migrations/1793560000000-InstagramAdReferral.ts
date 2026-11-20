import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Instagram reklamasidan kelgan Direct — reklama ID si (2026-11-20). */
export class InstagramAdReferral1793560000000 implements MigrationInterface {
  name = 'InstagramAdReferral1793560000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "ad_id" varchar(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE "marketing_campaigns" ADD COLUMN IF NOT EXISTS "meta_ad_ids" text[] NOT NULL DEFAULT '{}'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "marketing_campaigns" DROP COLUMN IF EXISTS "meta_ad_ids"`);
    await queryRunner.query(`ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "ad_id"`);
  }
}
