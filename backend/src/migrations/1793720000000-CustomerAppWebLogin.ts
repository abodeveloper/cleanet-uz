import { MigrationInterface, QueryRunner } from 'typeorm';

/** Kabinetga brauzerdan SMS kod bilan kirish: bir martalik kodlar va sessiyalar. */
export class CustomerAppWebLogin1793720000000 implements MigrationInterface {
  name = 'CustomerAppWebLogin1793720000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS "customer_app_codes" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "company_id" uuid NOT NULL,
        "purpose" varchar(12) NOT NULL,
        "phone" varchar(20) NOT NULL,
        "customer_id" uuid,
        "requester_id" uuid,
        "channel" varchar(10) NOT NULL,
        "code_hash" varchar(64) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "attempts" int NOT NULL DEFAULT 0,
        "consumed_at" timestamptz,
        CONSTRAINT "PK_customer_app_codes" PRIMARY KEY ("id"),
        CONSTRAINT "FK_customer_app_codes_company" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE
      )`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_customer_app_codes_phone" ON "customer_app_codes" ("company_id", "phone", "created_at")`,
    );
    await q.query(`
      CREATE TABLE IF NOT EXISTS "customer_app_sessions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "company_id" uuid NOT NULL,
        "customer_id" uuid NOT NULL,
        "phone" varchar(20) NOT NULL,
        "device_name" varchar(120),
        "last_seen_at" timestamptz NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "revoked_at" timestamptz,
        CONSTRAINT "PK_customer_app_sessions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_customer_app_sessions_company" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_customer_app_sessions_customer" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE
      )`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_customer_app_sessions_customer" ON "customer_app_sessions" ("company_id", "customer_id")`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "customer_app_sessions"`);
    await q.query(`DROP TABLE IF EXISTS "customer_app_codes"`);
  }
}
