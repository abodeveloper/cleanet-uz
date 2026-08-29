import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Buyurtma jurnaliga IP va qurilma. Xavfsizlik jurnalida bu allaqachon bor
 * edi, buyurtma tarixida esa «kim» faqat foydalanuvchi nomi bilan cheklangan.
 */
export class OrderActivityClientMeta1787000000000 implements MigrationInterface {
  name = 'OrderActivityClientMeta1787000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_activity_logs"
        ADD COLUMN IF NOT EXISTS "ip_address" VARCHAR(45),
        ADD COLUMN IF NOT EXISTS "user_agent" VARCHAR(512)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_activity_logs"
        DROP COLUMN IF EXISTS "user_agent",
        DROP COLUMN IF EXISTS "ip_address"
    `);
  }
}
