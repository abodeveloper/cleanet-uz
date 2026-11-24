import { MigrationInterface, QueryRunner } from 'typeorm';

/** Mijozga SMS (Eskiz): iz jadvali, korxona o'chirgichi, platforma chegarasi. */
export class CustomerSms1793710000000 implements MigrationInterface {
  name = 'CustomerSms1793710000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS "sms_messages" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "company_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "kind" varchar(24) NOT NULL,
        "phone_tail" varchar(4) NOT NULL,
        "status" varchar(16) NOT NULL DEFAULT 'pending',
        "segments" int NOT NULL DEFAULT 1,
        "provider_id" varchar(64),
        "error" varchar(300),
        "order_id" uuid,
        "dedupe_key" varchar(160),
        CONSTRAINT "PK_sms_messages" PRIMARY KEY ("id"),
        CONSTRAINT "FK_sms_messages_company" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE
      )`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_sms_messages_company_created" ON "sms_messages" ("company_id", "created_at")`,
    );
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_sms_messages_dedupe" ON "sms_messages" ("dedupe_key") WHERE "dedupe_key" IS NOT NULL`,
    );
    await q.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "customer_sms_enabled" boolean NOT NULL DEFAULT false`,
    );
    await q.query(
      `ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "sms_opt_out" boolean NOT NULL DEFAULT false`,
    );
    await q.query(
      `ALTER TABLE "platform_settings" ADD COLUMN IF NOT EXISTS "sms_monthly_company_limit" int NOT NULL DEFAULT 300`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "platform_settings" DROP COLUMN IF EXISTS "sms_monthly_company_limit"`,
    );
    await q.query(
      `ALTER TABLE "customers" DROP COLUMN IF EXISTS "sms_opt_out"`,
    );
    await q.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "customer_sms_enabled"`,
    );
    await q.query(`DROP TABLE IF EXISTS "sms_messages"`);
  }
}
