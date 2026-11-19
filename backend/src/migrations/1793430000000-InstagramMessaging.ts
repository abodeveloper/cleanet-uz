import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Instagram Direct → murojaat (2026-11-19). */
export class InstagramMessaging1793430000000 implements MigrationInterface {
  name = 'InstagramMessaging1793430000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "company_instagram_accounts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "ig_account_id" varchar(64) NOT NULL,
        "username" varchar(100),
        "client_business_id" varchar(64),
        "access_token" text,
        "subscribed" boolean NOT NULL DEFAULT false,
        "last_error" text,
        "connected_by_id" uuid,
        "disconnected_at" timestamptz,
        CONSTRAINT "PK_company_instagram_accounts" PRIMARY KEY ("id"),
        CONSTRAINT "FK_company_instagram_accounts_company" FOREIGN KEY ("company_id")
          REFERENCES "companies"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_company_instagram_accounts_active"
        ON "company_instagram_accounts" ("ig_account_id")
        WHERE "disconnected_at" IS NULL
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "instagram_messages" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "mid" varchar(255) NOT NULL,
        "ig_account_id" varchar(64) NOT NULL,
        "igsid" varchar(64) NOT NULL,
        "direction" varchar(8) NOT NULL,
        "text" text,
        "attachments" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "sent_at" timestamptz NOT NULL,
        "request_id" uuid,
        "sent_by_id" uuid,
        CONSTRAINT "PK_instagram_messages" PRIMARY KEY ("id"),
        CONSTRAINT "FK_instagram_messages_company" FOREIGN KEY ("company_id")
          REFERENCES "companies"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_instagram_messages_request" FOREIGN KEY ("request_id")
          REFERENCES "customer_order_requests"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_instagram_messages_mid" ON "instagram_messages" ("mid")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_instagram_messages_thread" ON "instagram_messages" ("company_id", "ig_account_id", "igsid", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_instagram_messages_request" ON "instagram_messages" ("request_id", "created_at")`,
    );
    await queryRunner.query(`
      ALTER TABLE "customer_order_requests"
        ADD COLUMN IF NOT EXISTS "instagram_sender_id" varchar(64),
        ADD COLUMN IF NOT EXISTS "instagram_account_id" varchar(64),
        ADD COLUMN IF NOT EXISTS "instagram_username" varchar(100)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "customer_order_requests"
        DROP COLUMN IF EXISTS "instagram_username",
        DROP COLUMN IF EXISTS "instagram_account_id",
        DROP COLUMN IF EXISTS "instagram_sender_id"
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "instagram_messages"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "company_instagram_accounts"`);
  }
}
