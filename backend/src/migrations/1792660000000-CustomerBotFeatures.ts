import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mijoz botining yangi imkoniyatlari:
 * - korxona sozlamasi (buyurtma so'rovi, baho, ish vaqti) — bo'sh JSONB =
 *   defaultlar (`common/settings/customer-bot.ts`);
 * - buyurtmaga mijoz bahosi va uning jurnal hodisasi;
 * - chat tili (`telegram_chat_prefs`) — bazada hali yo'q mehmon ham tanlaydi.
 */
export class CustomerBotFeatures1792660000000 implements MigrationInterface {
  name = 'CustomerBotFeatures1792660000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "customer_bot_settings" jsonb NOT NULL DEFAULT '{}'::jsonb`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "customer_rating" smallint`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "customer_rating_comment" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "customer_rated_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "telegram_chat_prefs" (
        "chat_id" character varying(64) NOT NULL,
        "locale" character varying(8) NOT NULL,
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_telegram_chat_prefs" PRIMARY KEY ("chat_id")
      )
    `);
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'customer_rated'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Enum qiymati olib tashlanmaydi (mavjud qatorlar o'qilmay qoladi).
    await queryRunner.query(`DROP TABLE IF EXISTS "telegram_chat_prefs"`);
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "customer_rated_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "customer_rating_comment"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "customer_rating"`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "customer_bot_settings"`,
    );
  }
}
