import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mijoz bonus dasturi (rahbar 2026-12-03): korxona sozlamasi, bonus
 * lotlari, buyurtmada ishlatilgani, mijozning tug'ilgan kuni. Qoida — `docs/agents/orders/bonus.md`.
 */
export class BonusLots1794000000000 implements MigrationInterface {
  name = 'BonusLots1794000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "bonus_program" jsonb NOT NULL DEFAULT '{}'::jsonb`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "bonus_lots" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "customer_id" uuid NOT NULL,
        "kind" varchar(16) NOT NULL,
        "amount" numeric(12,2) NOT NULL,
        "remaining" numeric(12,2) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "dedupe_key" varchar(80),
        "order_id" uuid,
        "note" varchar(200),
        "created_by_id" uuid,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_bonus_lots" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_bonus_lots_remaining" CHECK ("remaining" >= 0 AND "remaining" <= "amount")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_bonus_lots_customer" ON "bonus_lots" ("company_id", "customer_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_bonus_lots_dedupe" ON "bonus_lots" ("company_id", "customer_id", "dedupe_key") WHERE "dedupe_key" IS NOT NULL`,
    );
    // Qaysi buyurtma qaysi lotdan qancha olgan — bekor bo'lsa aniq o'sha
    // lotga (o'z muddati bilan) qaytadi.
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "bonus_redemptions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "customer_id" uuid NOT NULL,
        "order_id" uuid NOT NULL,
        "lot_id" uuid NOT NULL,
        "amount" numeric(12,2) NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_bonus_redemptions" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_bonus_redemptions_order" ON "bonus_redemptions" ("order_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_bonus_redemptions_customer" ON "bonus_redemptions" ("company_id", "customer_id")`,
    );
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "bonus_amount" numeric(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "bonus_opt_out" boolean NOT NULL DEFAULT false
    `);
    await queryRunner.query(`
      ALTER TABLE "customers"
        ADD COLUMN IF NOT EXISTS "birth_date" date,
        ADD COLUMN IF NOT EXISTS "birth_date_set_at" timestamptz
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customers" DROP COLUMN IF EXISTS "birth_date_set_at", DROP COLUMN IF EXISTS "birth_date"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "bonus_opt_out", DROP COLUMN IF EXISTS "bonus_amount"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "bonus_redemptions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "bonus_lots"`);
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "bonus_program"`,
    );
  }
}
