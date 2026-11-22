import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Botdagi past bahoda mijoz ko'rsatgan muammoli buyum(lar) — sifat shikoyati
 * shundan oladi (ayb faqat o'sha buyumni yuvgan/qadoqlaganga yoziladi).
 */
export class OrderRatingItems1793600000000 implements MigrationInterface {
  name = 'OrderRatingItems1793600000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "customer_rating_item_ids" jsonb`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "orders" DROP COLUMN IF EXISTS "customer_rating_item_ids"`);
  }
}
