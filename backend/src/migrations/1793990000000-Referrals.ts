import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * «Do'st tavsiyasi» (aksiyalar 2-bosqichi, rahbar qarorlari 2026-12-02):
 * havola `/start r_<kod>` → do'stga birinchi buyurtmaga chegirma, buyurtmasi
 * yakunlanganda taklif qilganga keyingi buyurtmaga chegirma. Qoida —
 * `docs/agents/orders/promotions.md` («Referral»).
 */
export class Referrals1793990000000 implements MigrationInterface {
  name = 'Referrals1793990000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "promotions"
        ADD COLUMN IF NOT EXISTS "referrer_reward_amount" numeric(12,2),
        ADD COLUMN IF NOT EXISTS "referrer_valid_days" int
    `);
    await queryRunner.query(`
      ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "referral_code" varchar(12)
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_customers_company_referral_code"
        ON "customers" ("company_id", "referral_code") WHERE "referral_code" IS NOT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "order_promotions"
        ADD COLUMN IF NOT EXISTS "referral_id" uuid,
        ADD COLUMN IF NOT EXISTS "referral_role" varchar(8)
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "referrals" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "referrer_id" uuid NOT NULL,
        "friend_chat_id" varchar(64) NOT NULL,
        "friend_customer_id" uuid,
        "status" varchar(12) NOT NULL DEFAULT 'visited',
        "friend_order_id" uuid,
        "promotion_id" uuid,
        "reward_amount" numeric(12,2),
        "rewarded_at" timestamptz,
        "expires_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_referrals" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_referrals_friend_chat" ON "referrals" ("company_id", "friend_chat_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_referrals_referrer" ON "referrals" ("company_id", "referrer_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_referrals_status" ON "referrals" ("status")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "referrals"`);
    await queryRunner.query(
      `ALTER TABLE "order_promotions" DROP COLUMN IF EXISTS "referral_role", DROP COLUMN IF EXISTS "referral_id"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_customers_company_referral_code"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP COLUMN IF EXISTS "referral_code"`,
    );
    await queryRunner.query(
      `ALTER TABLE "promotions" DROP COLUMN IF EXISTS "referrer_valid_days", DROP COLUMN IF EXISTS "referrer_reward_amount"`,
    );
  }
}
