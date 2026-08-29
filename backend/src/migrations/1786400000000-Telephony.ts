import { MigrationInterface, QueryRunner } from 'typeorm';

export class Telephony1786400000000 implements MigrationInterface {
  name = 'Telephony1786400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Tip nomlari TypeORM standartida (`<jadval>_<ustun>_enum`) — shu sababli
    // `companies` va `telephony_calls` uchun ALOHIDA provider tipi bor.
    // Umumiy tip `synchronize` rejimida qayta yaratilib xato beradi.
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "companies_telephony_provider_enum" AS ENUM ('zadarma');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "telephony_calls_provider_enum" AS ENUM ('zadarma');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "telephony_calls_direction_enum" AS ENUM
          ('incoming', 'outgoing', 'internal');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "telephony_calls_status_enum" AS ENUM
          ('ringing', 'answered', 'missed', 'busy', 'cancelled', 'failed');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$
    `);

    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "telephony_provider" "companies_telephony_provider_enum",
        ADD COLUMN IF NOT EXISTS "telephony_api_key" VARCHAR(255),
        ADD COLUMN IF NOT EXISTS "telephony_api_secret" VARCHAR(255),
        ADD COLUMN IF NOT EXISTS "telephony_webhook_token" VARCHAR(64),
        ADD COLUMN IF NOT EXISTS "telephony_enabled" BOOLEAN NOT NULL DEFAULT false
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_companies_telephony_webhook_token"
        ON "companies" ("telephony_webhook_token")
        WHERE "telephony_webhook_token" IS NOT NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "telephony_extension" VARCHAR(20)
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "telephony_calls" (
        "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" UUID NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "provider" "telephony_calls_provider_enum" NOT NULL,
        "external_id" VARCHAR(128) NOT NULL,
        "direction" "telephony_calls_direction_enum" NOT NULL,
        "status" "telephony_calls_status_enum" NOT NULL DEFAULT 'ringing',
        "caller_number" VARCHAR(32) NOT NULL,
        "callee_number" VARCHAR(32),
        "internal_extension" VARCHAR(20),
        "customer_id" UUID,
        "operator_id" UUID,
        "started_at" TIMESTAMPTZ NOT NULL,
        "answered_at" TIMESTAMPTZ,
        "ended_at" TIMESTAMPTZ,
        "duration_sec" INTEGER NOT NULL DEFAULT 0,
        "recording_id" VARCHAR(255),
        "call_log_id" UUID,
        "raw_payload" JSONB,
        CONSTRAINT "PK_telephony_calls" PRIMARY KEY ("id"),
        CONSTRAINT "FK_telephony_calls_customer" FOREIGN KEY ("customer_id")
          REFERENCES "customers"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_telephony_calls_operator" FOREIGN KEY ("operator_id")
          REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_telephony_calls_call_log" FOREIGN KEY ("call_log_id")
          REFERENCES "customer_call_logs"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_telephony_calls_external"
        ON "telephony_calls" ("company_id", "provider", "external_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_telephony_calls_company_started"
        ON "telephony_calls" ("company_id", "started_at")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_telephony_calls_company_customer_started"
        ON "telephony_calls" ("company_id", "customer_id", "started_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "telephony_calls"`);
    await queryRunner.query(`
      ALTER TABLE "users" DROP COLUMN IF EXISTS "telephony_extension"
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "UQ_companies_telephony_webhook_token"
    `);
    await queryRunner.query(`
      ALTER TABLE "companies"
        DROP COLUMN IF EXISTS "telephony_enabled",
        DROP COLUMN IF EXISTS "telephony_webhook_token",
        DROP COLUMN IF EXISTS "telephony_api_secret",
        DROP COLUMN IF EXISTS "telephony_api_key",
        DROP COLUMN IF EXISTS "telephony_provider"
    `);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "telephony_calls_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "telephony_calls_direction_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "telephony_calls_provider_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "companies_telephony_provider_enum"`,
    );
  }
}
