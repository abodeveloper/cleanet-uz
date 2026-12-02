import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Aksiya nomzodlari (rahbar qarori 5, 2026-12-02): promokod va kanal bonusi
 * qo'shilmaydi, KATTASI. Kattasi gilam o'lchangandan keyingina ma'lum, shuning
 * uchun buyurtmada ikkala nomzod turadi, g'olibni har qayta hisoblash tanlaydi
 * (`order_promotions.wins`). Bitta aksiya bir buyurtmada bir marta.
 *
 * `customer_order_requests.promo_code` — mijoz bot yoki Kabinetda kiritgan
 * kod; murojaat buyurtmaga bog'langanda qo'llanadi.
 */
export class PromotionCandidates1793970000000 implements MigrationInterface {
  name = 'PromotionCandidates1793970000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_order_promotions_order"`);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_order_promotions_order_promotion" ON "order_promotions" ("order_id", "promotion_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_order_promotions_order" ON "order_promotions" ("order_id")
    `);
    await queryRunner.query(`
      ALTER TABLE "order_promotions" ADD COLUMN IF NOT EXISTS "wins" boolean NOT NULL DEFAULT true
    `);
    await queryRunner.query(`
      ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "promo_code" varchar(32)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "promo_code"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_promotions" DROP COLUMN IF EXISTS "wins"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_order_promotions_order"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_order_promotions_order_promotion"`,
    );
    // Eski bitta-qator indeks faqat bittadan ortiq qator bo'lmasa tiklanadi.
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_order_promotions_order" ON "order_promotions" ("order_id") WHERE "removed_at" IS NULL AND "wins"
    `);
  }
}
