import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * SMS xabarnoma e'lonlardan ALOHIDA (rahbar qarori, 2026-11-29): o'z jadvali
 * `promo_sms_campaigns`, yetkazish qatorlari `promo_sms_deliveries`.
 * E'londagi SMS ustunlari va `announcement_sms_deliveries` olib tashlanadi —
 * ular orqali hali bironta SMS yuborilmagan.
 */
export class PromoSmsCampaigns1793860000000 implements MigrationInterface {
  name = 'PromoSmsCampaigns1793860000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "promo_sms_campaigns" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "text" varchar(400),
        "full_text" varchar(500),
        "moderation" varchar(16),
        "moderation_raw" varchar(32),
        "submitted_at" timestamptz,
        "audience" jsonb NOT NULL DEFAULT '{"kind":"all"}',
        "status" varchar(16) NOT NULL DEFAULT 'draft',
        "send_at" timestamptz,
        "dispatch_id" int,
        "started_at" timestamptz,
        "finished_at" timestamptz,
        "total" int NOT NULL DEFAULT 0,
        "reserved" int NOT NULL DEFAULT 0,
        "settled_at" timestamptz,
        "cost" int,
        "settle_raw" text,
        "error" varchar(40),
        "created_by_id" uuid,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_promo_sms_campaigns" PRIMARY KEY ("id"),
        CONSTRAINT "FK_promo_sms_campaigns_company" FOREIGN KEY ("company_id")
          REFERENCES "companies"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_promo_sms_campaigns_company" ON "promo_sms_campaigns" ("company_id", "created_at")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_promo_sms_campaigns_status" ON "promo_sms_campaigns" ("status", "send_at")
    `);
    await queryRunner.query(`CREATE SEQUENCE IF NOT EXISTS "promo_sms_dispatch_seq" START 1000`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "promo_sms_deliveries" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "campaign_id" uuid NOT NULL,
        "company_id" uuid NOT NULL,
        "customer_id" uuid NOT NULL,
        "status" varchar(16) NOT NULL DEFAULT 'pending',
        "eskiz_status" varchar(24),
        "parts" int NOT NULL DEFAULT 1,
        "submitted_at" timestamptz,
        "error" varchar(200),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_promo_sms_deliveries" PRIMARY KEY ("id"),
        CONSTRAINT "FK_promo_sms_deliveries_campaign" FOREIGN KEY ("campaign_id")
          REFERENCES "promo_sms_campaigns"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_promo_sms_deliveries_company" FOREIGN KEY ("company_id")
          REFERENCES "companies"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_promo_sms_deliveries_customer" FOREIGN KEY ("customer_id")
          REFERENCES "customers"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_promo_sms_deliveries_customer"
        ON "promo_sms_deliveries" ("campaign_id", "customer_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_promo_sms_deliveries_status" ON "promo_sms_deliveries" ("campaign_id", "status")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_promo_sms_deliveries_customer_sent"
        ON "promo_sms_deliveries" ("customer_id", "submitted_at")
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "announcement_sms_deliveries"`);
    await queryRunner.query(`DROP SEQUENCE IF EXISTS "announcement_sms_dispatch_seq"`);
    await queryRunner.query(`
      ALTER TABLE "announcements"
        DROP COLUMN IF EXISTS "sms_text",
        DROP COLUMN IF EXISTS "sms_full",
        DROP COLUMN IF EXISTS "sms_moderation",
        DROP COLUMN IF EXISTS "sms_moderation_raw",
        DROP COLUMN IF EXISTS "sms_submitted_at",
        DROP COLUMN IF EXISTS "sms_status",
        DROP COLUMN IF EXISTS "sms_send_at",
        DROP COLUMN IF EXISTS "sms_dispatch_id",
        DROP COLUMN IF EXISTS "sms_started_at",
        DROP COLUMN IF EXISTS "sms_finished_at",
        DROP COLUMN IF EXISTS "sms_total",
        DROP COLUMN IF EXISTS "sms_reserved",
        DROP COLUMN IF EXISTS "sms_settled_at",
        DROP COLUMN IF EXISTS "sms_cost",
        DROP COLUMN IF EXISTS "sms_settle_raw",
        DROP COLUMN IF EXISTS "sms_error"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "promo_sms_deliveries"`);
    await queryRunner.query(`DROP SEQUENCE IF EXISTS "promo_sms_dispatch_seq"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "promo_sms_campaigns"`);
  }
}
