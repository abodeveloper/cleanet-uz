import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Instagram: operator AI'ni qo'lda to'xtatadi yoki suhbatni AI'ga qaytaradi
 * (2026-11-19). Qaytarishdan oldingi operator xabarlari AI'ni jim qilmaydi.
 */
export class InstagramAiResume1793460000000 implements MigrationInterface {
  name = 'InstagramAiResume1793460000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "ai_resumed_at" timestamptz`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "ai_paused_at" timestamptz`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "ai_paused_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "ai_resumed_at"`,
    );
  }
}
