import type { MigrationInterface, QueryRunner } from 'typeorm';

/** E'lon SMS'ini yuborish — holat, yetkazish qatorlari, Eskiz dispatch raqami. */
export class AnnouncementSmsSend1793850000000 implements MigrationInterface {
  name = 'AnnouncementSmsSend1793850000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "announcements"
        ADD COLUMN IF NOT EXISTS "sms_status" varchar(16),
        ADD COLUMN IF NOT EXISTS "sms_send_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "sms_dispatch_id" int,
        ADD COLUMN IF NOT EXISTS "sms_started_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "sms_finished_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "sms_total" int NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "sms_reserved" int NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "sms_settled_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "sms_cost" int,
        ADD COLUMN IF NOT EXISTS "sms_settle_raw" text,
        ADD COLUMN IF NOT EXISTS "sms_error" varchar(40)
    `);
    await queryRunner.query(`CREATE SEQUENCE IF NOT EXISTS "announcement_sms_dispatch_seq" START 1000`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "announcement_sms_deliveries" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "announcement_id" uuid NOT NULL,
        "company_id" uuid NOT NULL,
        "customer_id" uuid NOT NULL,
        "status" varchar(16) NOT NULL DEFAULT 'pending',
        "eskiz_status" varchar(24),
        "parts" int NOT NULL DEFAULT 1,
        "submitted_at" timestamptz,
        "error" varchar(200),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_announcement_sms_deliveries" PRIMARY KEY ("id"),
        CONSTRAINT "FK_announcement_sms_deliveries_announcement" FOREIGN KEY ("announcement_id")
          REFERENCES "announcements"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_announcement_sms_deliveries_company" FOREIGN KEY ("company_id")
          REFERENCES "companies"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_announcement_sms_deliveries_customer" FOREIGN KEY ("customer_id")
          REFERENCES "customers"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_announcement_sms_deliveries_customer"
        ON "announcement_sms_deliveries" ("announcement_id", "customer_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_announcement_sms_deliveries_status"
        ON "announcement_sms_deliveries" ("announcement_id", "status")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_announcement_sms_deliveries_customer_sent"
        ON "announcement_sms_deliveries" ("customer_id", "submitted_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "announcement_sms_deliveries"`);
    await queryRunner.query(`DROP SEQUENCE IF EXISTS "announcement_sms_dispatch_seq"`);
    await queryRunner.query(`
      ALTER TABLE "announcements"
        DROP COLUMN IF EXISTS "sms_error", DROP COLUMN IF EXISTS "sms_settle_raw",
        DROP COLUMN IF EXISTS "sms_cost", DROP COLUMN IF EXISTS "sms_settled_at",
        DROP COLUMN IF EXISTS "sms_reserved", DROP COLUMN IF EXISTS "sms_total",
        DROP COLUMN IF EXISTS "sms_finished_at", DROP COLUMN IF EXISTS "sms_started_at",
        DROP COLUMN IF EXISTS "sms_dispatch_id", DROP COLUMN IF EXISTS "sms_send_at",
        DROP COLUMN IF EXISTS "sms_status"
    `);
  }
}
