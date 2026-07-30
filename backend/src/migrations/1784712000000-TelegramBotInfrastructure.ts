import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Telegram bot: chat_id bog'lash, session, link token, lokatsiya auditi, OTP.
 */
export class TelegramBotInfrastructure1784712000000 implements MigrationInterface {
  name = 'TelegramBotInfrastructure1784712000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "telegram_chat_id" character varying(64)
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_users_telegram_chat_id"
        ON "users" ("telegram_chat_id")
        WHERE "telegram_chat_id" IS NOT NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "customers"
        ADD COLUMN IF NOT EXISTS "telegram_chat_id" character varying(64)
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_customers_telegram_chat_id"
        ON "customers" ("telegram_chat_id")
        WHERE "telegram_chat_id" IS NOT NULL
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."customer_location_source_enum" AS ENUM (
          'erp', 'telegram_staff', 'telegram_customer'
        );
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "customer_location_updates" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "customer_id" uuid NOT NULL,
        "location_lat" numeric(10,7) NOT NULL,
        "location_lng" numeric(10,7) NOT NULL,
        "source" "public"."customer_location_source_enum" NOT NULL,
        "actor_user_id" uuid,
        CONSTRAINT "PK_customer_location_updates" PRIMARY KEY ("id"),
        CONSTRAINT "FK_clu_customer"
          FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_clu_actor"
          FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_clu_customer_created"
        ON "customer_location_updates" ("company_id", "customer_id", "created_at")
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "telegram_bot_sessions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "chat_id" character varying(64) NOT NULL,
        "state" character varying(64) NOT NULL,
        "payload" jsonb,
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        CONSTRAINT "PK_telegram_bot_sessions" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_telegram_bot_sessions_chat"
        ON "telegram_bot_sessions" ("chat_id")
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "telegram_link_tokens" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "token" character varying(64) NOT NULL,
        "kind" character varying(20) NOT NULL,
        "user_id" uuid,
        "company_id" uuid,
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "used_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_telegram_link_tokens" PRIMARY KEY ("id"),
        CONSTRAINT "FK_tlt_user"
          FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_telegram_link_tokens_token"
        ON "telegram_link_tokens" ("token")
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."auth_otp_purpose_enum" AS ENUM (
          'login_reset', 'link'
        );
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "auth_otp_codes" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "phone" character varying(20) NOT NULL,
        "company_id" uuid,
        "purpose" "public"."auth_otp_purpose_enum" NOT NULL,
        "code_hash" character varying(255) NOT NULL,
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "attempts" integer NOT NULL DEFAULT 0,
        "consumed_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_auth_otp_codes" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_auth_otp_phone_purpose"
        ON "auth_otp_codes" ("phone", "purpose", "created_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "auth_otp_codes"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."auth_otp_purpose_enum"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "telegram_link_tokens"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "telegram_bot_sessions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "customer_location_updates"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."customer_location_source_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_customers_telegram_chat_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP COLUMN IF EXISTS "telegram_chat_id"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_users_telegram_chat_id"`);
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "telegram_chat_id"`,
    );
  }
}
