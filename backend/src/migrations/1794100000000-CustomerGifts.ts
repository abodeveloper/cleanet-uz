import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xodim mijozga beradigan sovg'a (rahbar 2026-12-03): keyingi buyurtmaga
 * bir martalik chegirma yoki bonus (bonus — `bonus_lots` da, bu yerda iz). Buyurtmaga aksiya nomzodi bo'lib qo'shiladi
 * (`order_promotions.gift_id`, `promotion_id` endi bo'sh bo'lishi mumkin).
 * Bonus lotiga xabar izi. Qoida — `docs/agents/orders/bonus.md`.
 */
export class CustomerGifts1794100000000 implements MigrationInterface {
  name = 'CustomerGifts1794100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "customer_gifts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "customer_id" uuid NOT NULL,
        "kind" varchar(16) NOT NULL DEFAULT 'discount',
        "bonus_lot_id" uuid,
        "reason" varchar(16) NOT NULL,
        "reward_type" varchar(16) NOT NULL,
        "reward_value" numeric(12,2) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "order_id" uuid,
        "note" varchar(300),
        "given_by_id" uuid,
        "notified" jsonb,
        "revoked_at" timestamptz,
        "revoked_by_id" uuid,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_customer_gifts" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_customer_gifts_value" CHECK ("reward_value" > 0)
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_customer_gifts_customer" ON "customer_gifts" ("company_id", "customer_id", "created_at")`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_promotions" ALTER COLUMN "promotion_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_promotions" ADD COLUMN IF NOT EXISTS "gift_id" uuid`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "order_promotions" ADD CONSTRAINT "FK_order_promotions_gift"
          FOREIGN KEY ("gift_id") REFERENCES "customer_gifts"("id") ON DELETE RESTRICT;
      EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "order_promotions" ADD CONSTRAINT "CHK_order_promotions_source"
          CHECK ("promotion_id" IS NOT NULL OR "gift_id" IS NOT NULL);
      EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_order_promotions_order_gift" ON "order_promotions" ("order_id", "gift_id") WHERE "gift_id" IS NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "bonus_lots" ADD COLUMN IF NOT EXISTS "notified" jsonb`,
    );
    await queryRunner.query(
      `ALTER TABLE "bonus_lots" ADD COLUMN IF NOT EXISTS "expiry_notified_at" timestamptz`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "bonus_lots" DROP COLUMN IF EXISTS "expiry_notified_at", DROP COLUMN IF EXISTS "notified"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_order_promotions_order_gift"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_promotions" DROP CONSTRAINT IF EXISTS "CHK_order_promotions_source"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_promotions" DROP CONSTRAINT IF EXISTS "FK_order_promotions_gift"`,
    );
    await queryRunner.query(
      `DELETE FROM "order_promotions" WHERE "promotion_id" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_promotions" DROP COLUMN IF EXISTS "gift_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_promotions" ALTER COLUMN "promotion_id" SET NOT NULL`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "customer_gifts"`);
  }
}
