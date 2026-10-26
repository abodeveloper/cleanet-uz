import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * AI sarfi: savol bo'yicha token va narx (jurnalda), xodim × kun bo'yicha
 * yig'indi (`ai_usage_days` — jurnal tozalansa ham oy hisobi qoladi) va
 * platforma chegaralari (kunlik savol, oylik $, 1 mln token narxi).
 */
export class AiUsageLimits1792910000000 implements MigrationInterface {
  name = 'AiUsageLimits1792910000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "ai_assistant_logs"
        ADD COLUMN IF NOT EXISTS "provider" character varying(20),
        ADD COLUMN IF NOT EXISTS "input_tokens" integer,
        ADD COLUMN IF NOT EXISTS "output_tokens" integer,
        ADD COLUMN IF NOT EXISTS "cost_usd" numeric(12,6)
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_usage_days" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "day" date NOT NULL,
        "questions" integer NOT NULL DEFAULT 0,
        "input_tokens" bigint NOT NULL DEFAULT 0,
        "output_tokens" bigint NOT NULL DEFAULT 0,
        "cost_usd" numeric(12,6) NOT NULL DEFAULT 0,
        CONSTRAINT "PK_ai_usage_days" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ai_usage_days_user_day"
        ON "ai_usage_days" ("company_id", "user_id", "day")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ai_usage_days_day"
        ON "ai_usage_days" ("day")
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        ADD COLUMN IF NOT EXISTS "ai_daily_company_limit" integer NOT NULL DEFAULT 100,
        ADD COLUMN IF NOT EXISTS "ai_daily_user_limit" integer NOT NULL DEFAULT 30,
        ADD COLUMN IF NOT EXISTS "ai_monthly_company_usd" numeric(10,2) NOT NULL DEFAULT 5,
        ADD COLUMN IF NOT EXISTS "ai_price_input_per_m" numeric(10,4),
        ADD COLUMN IF NOT EXISTS "ai_price_output_per_m" numeric(10,4)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        DROP COLUMN IF EXISTS "ai_price_output_per_m",
        DROP COLUMN IF EXISTS "ai_price_input_per_m",
        DROP COLUMN IF EXISTS "ai_monthly_company_usd",
        DROP COLUMN IF EXISTS "ai_daily_user_limit",
        DROP COLUMN IF EXISTS "ai_daily_company_limit"
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_usage_days"`);
    await queryRunner.query(`
      ALTER TABLE "ai_assistant_logs"
        DROP COLUMN IF EXISTS "cost_usd",
        DROP COLUMN IF EXISTS "output_tokens",
        DROP COLUMN IF EXISTS "input_tokens",
        DROP COLUMN IF EXISTS "provider"
    `);
  }
}
