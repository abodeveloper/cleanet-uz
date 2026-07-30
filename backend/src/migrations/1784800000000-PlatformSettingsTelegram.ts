import { MigrationInterface, QueryRunner } from 'typeorm';

export class PlatformSettingsTelegram1784800000000 implements MigrationInterface {
  name = 'PlatformSettingsTelegram1784800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "platform_settings" (
        "id" character varying(32) NOT NULL,
        "telegram_bot_token" character varying(255),
        "telegram_bot_username" character varying(100),
        "telegram_webhook_secret" character varying(255),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_platform_settings" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      INSERT INTO "platform_settings" ("id")
      VALUES ('default')
      ON CONFLICT ("id") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "platform_settings"`);
  }
}
