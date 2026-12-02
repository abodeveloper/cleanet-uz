import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Aksiyalar, 1-bosqich (rahbar qarori 2026-12-02): promokod va kanal bonusi.
 * Faqat chegirma — kassaga yozuv yo'q. Turlar varchar (Postgres enum emas):
 * yangi qiymat migratsiyasiz qo'shiladi.
 *
 * `orders.pre_promo_total` eski qatorlarda BO'SH qoladi — u davrda aksiya
 * yo'q edi, maosh bazasi `orderPayBase` da jami summaga tushadi.
 */
export class Promotions1793960000000 implements MigrationInterface {
  name = 'Promotions1793960000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "promotions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "name" varchar(120) NOT NULL,
        "kind" varchar(16) NOT NULL,
        "code" varchar(32),
        "reward_type" varchar(16) NOT NULL,
        "reward_value" decimal(12,2) NOT NULL,
        "max_discount" decimal(12,2),
        "min_order_amount" decimal(12,2),
        "starts_at" timestamptz,
        "ends_at" timestamptz,
        "total_limit" int,
        "per_customer_limit" int DEFAULT 1,
        "new_customers_only" boolean NOT NULL DEFAULT false,
        "channels" jsonb,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_by_id" uuid,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_promotions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_promotions_company" FOREIGN KEY ("company_id")
          REFERENCES "companies"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_promotions_company_created" ON "promotions" ("company_id", "created_at")
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_promotions_company_code" ON "promotions" ("company_id", "code") WHERE "code" IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "order_promotions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "order_id" uuid NOT NULL,
        "promotion_id" uuid NOT NULL,
        "customer_id" uuid,
        "source" varchar(16) NOT NULL,
        "code_entered" varchar(32),
        "applied_by_id" uuid,
        "fixed_amount" decimal(12,2),
        "split_from_order_id" uuid,
        "removed_at" timestamptz,
        "removed_by_id" uuid,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_order_promotions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_order_promotions_order" FOREIGN KEY ("order_id")
          REFERENCES "orders"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_order_promotions_promotion" FOREIGN KEY ("promotion_id")
          REFERENCES "promotions"("id") ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_order_promotions_order" ON "order_promotions" ("order_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_order_promotions_promotion" ON "order_promotions" ("promotion_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_order_promotions_customer" ON "order_promotions" ("company_id", "customer_id")
    `);

    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "promo_discount_amount" decimal(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "pre_promo_total" decimal(12,2)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP COLUMN IF EXISTS "pre_promo_total",
        DROP COLUMN IF EXISTS "promo_discount_amount"
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "order_promotions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "promotions"`);
  }
}
