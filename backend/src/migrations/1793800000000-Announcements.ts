import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mijozlar uchun e'lonlar (Kabinet + ixtiyoriy bot), botga yetkazish
 * navbati, ko'rishlar va mijozning e'lonlardan voz kechishi.
 */
export class Announcements1793800000000 implements MigrationInterface {
  name = 'Announcements1793800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "announcements" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "kind" varchar(16) NOT NULL DEFAULT 'promo',
        "title" varchar(120) NOT NULL,
        "body" varchar(800) NOT NULL DEFAULT '',
        "photo" varchar(512),
        "button" varchar(16) NOT NULL DEFAULT 'order',
        "service_id" uuid,
        "audience" varchar(16) NOT NULL DEFAULT 'all',
        "status" varchar(16) NOT NULL DEFAULT 'draft',
        "starts_at" timestamptz NOT NULL,
        "ends_at" timestamptz,
        "pinned" boolean NOT NULL DEFAULT false,
        "bot_status" varchar(16),
        "bot_send_at" timestamptz,
        "bot_started_at" timestamptz,
        "bot_finished_at" timestamptz,
        "bot_total" int NOT NULL DEFAULT 0,
        "created_by_id" uuid,
        CONSTRAINT "PK_announcements" PRIMARY KEY ("id"),
        CONSTRAINT "FK_announcements_company" FOREIGN KEY ("company_id")
          REFERENCES "companies"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_announcements_service" FOREIGN KEY ("service_id")
          REFERENCES "services"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_announcements_company_status"
        ON "announcements" ("company_id", "status")
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "announcement_deliveries" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "announcement_id" uuid NOT NULL,
        "company_id" uuid NOT NULL,
        "customer_id" uuid,
        "chat_id" varchar(64) NOT NULL,
        "status" varchar(16) NOT NULL DEFAULT 'pending',
        "attempts" int NOT NULL DEFAULT 0,
        "claimed_at" timestamptz,
        "sent_at" timestamptz,
        "opted_out_at" timestamptz,
        "error" varchar(200),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_announcement_deliveries" PRIMARY KEY ("id"),
        CONSTRAINT "FK_announcement_deliveries_announcement" FOREIGN KEY ("announcement_id")
          REFERENCES "announcements"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_announcement_deliveries_customer" FOREIGN KEY ("customer_id")
          REFERENCES "customers"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_announcement_deliveries_chat"
        ON "announcement_deliveries" ("announcement_id", "chat_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_announcement_deliveries_pending"
        ON "announcement_deliveries" ("announcement_id", "status")
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "announcement_views" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "announcement_id" uuid NOT NULL,
        "company_id" uuid NOT NULL,
        "customer_id" uuid NOT NULL,
        "viewed_at" timestamptz NOT NULL DEFAULT now(),
        "clicked_at" timestamptz,
        CONSTRAINT "PK_announcement_views" PRIMARY KEY ("id"),
        CONSTRAINT "FK_announcement_views_announcement" FOREIGN KEY ("announcement_id")
          REFERENCES "announcements"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_announcement_views_customer" FOREIGN KEY ("customer_id")
          REFERENCES "customers"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_announcement_views_customer"
        ON "announcement_views" ("announcement_id", "customer_id")
    `);
    await queryRunner.query(`
      ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "promo_opt_out_at" timestamptz
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN IF EXISTS "promo_opt_out_at"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "announcement_views"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "announcement_deliveries"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "announcements"`);
  }
}
