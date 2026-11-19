import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Instagram: mijoz javobimizni qachon ko'rdi (`messaging_seen`, 2026-11-19). */
export class InstagramReadReceipts1793450000000 implements MigrationInterface {
  name = 'InstagramReadReceipts1793450000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "instagram_messages" ADD COLUMN IF NOT EXISTS "read_at" timestamptz`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "instagram_messages" DROP COLUMN IF EXISTS "read_at"`,
    );
  }
}
