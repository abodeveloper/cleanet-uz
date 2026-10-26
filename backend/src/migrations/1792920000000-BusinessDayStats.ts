import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Korxonaning kunlik biznes ko'rsatkichlari (AI tahlili va trend manbai).
 * Ma'lumot bu yerda TO'LDIRILMAYDI — servis birinchi so'rovda yetishmagan
 * kunlarni o'zi hisoblaydi (ko'pi bilan 400 kun orqaga).
 */
export class BusinessDayStats1792920000000 implements MigrationInterface {
  name = 'BusinessDayStats1792920000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "business_day_stats" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "day" date NOT NULL,
        "revenue" numeric(14,2) NOT NULL DEFAULT 0,
        "expenses" numeric(14,2) NOT NULL DEFAULT 0,
        "orders_created" integer NOT NULL DEFAULT 0,
        "orders_cancelled" integer NOT NULL DEFAULT 0,
        "orders_returning" integer NOT NULL DEFAULT 0,
        "orders_completed" integer NOT NULL DEFAULT 0,
        "completed_amount" numeric(14,2) NOT NULL DEFAULT 0,
        "promised_completed" integer NOT NULL DEFAULT 0,
        "on_time_completed" integer NOT NULL DEFAULT 0,
        "lead_hours_sum" numeric(14,2) NOT NULL DEFAULT 0,
        "lead_count" integer NOT NULL DEFAULT 0,
        "lead_hours_median" numeric(10,2),
        "items_washed" integer NOT NULL DEFAULT 0,
        "rewash_items" integer NOT NULL DEFAULT 0,
        "area_washed" numeric(14,2) NOT NULL DEFAULT 0,
        "new_customers" integer NOT NULL DEFAULT 0,
        "computed_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_business_day_stats" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_business_day_stats_company_day"
        ON "business_day_stats" ("company_id", "day")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "business_day_stats"`);
  }
}
