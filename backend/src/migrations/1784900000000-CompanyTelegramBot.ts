import { MigrationInterface, QueryRunner } from 'typeorm';

export class CompanyTelegramBot1784900000000 implements MigrationInterface {
  name = 'CompanyTelegramBot1784900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "telegram_bot_token" character varying(255),
        ADD COLUMN IF NOT EXISTS "telegram_bot_username" character varying(100),
        ADD COLUMN IF NOT EXISTS "telegram_webhook_secret" character varying(255)
    `);

    await queryRunner.query(`
      ALTER TABLE "telegram_bot_sessions"
        ADD COLUMN IF NOT EXISTS "bot_key" character varying(80) NOT NULL DEFAULT 'platform'
    `);

    await queryRunner.query(`
      DROP INDEX IF EXISTS "UQ_telegram_bot_sessions_chat"
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_telegram_bot_sessions_bot_chat"
        ON "telegram_bot_sessions" ("bot_key", "chat_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "UQ_telegram_bot_sessions_bot_chat"
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_telegram_bot_sessions_chat"
        ON "telegram_bot_sessions" ("chat_id")
    `);
    await queryRunner.query(`
      ALTER TABLE "telegram_bot_sessions" DROP COLUMN IF EXISTS "bot_key"
    `);
    await queryRunner.query(`
      ALTER TABLE "companies"
        DROP COLUMN IF EXISTS "telegram_bot_token",
        DROP COLUMN IF EXISTS "telegram_bot_username",
        DROP COLUMN IF EXISTS "telegram_webhook_secret"
    `);
  }
}
