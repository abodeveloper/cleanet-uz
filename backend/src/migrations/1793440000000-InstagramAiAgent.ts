import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Instagram AI agenti (2026-11-19): korxona o'chirgichi, AI yozgan xabar
 * belgisi va «operatorga o'tkazildi» izi.
 */
export class InstagramAiAgent1793440000000 implements MigrationInterface {
  name = 'InstagramAiAgent1793440000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "instagram_ai_enabled" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "instagram_messages" ADD COLUMN IF NOT EXISTS "by_ai" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "ai_handoff_at" timestamptz`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "ai_handoff_reason" varchar(16)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "ai_handoff_reason"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "ai_handoff_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "instagram_messages" DROP COLUMN IF EXISTS "by_ai"`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "instagram_ai_enabled"`,
    );
  }
}
