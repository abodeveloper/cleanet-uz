import { MigrationInterface, QueryRunner } from 'typeorm';

export class AiAssistantLogRetention1787600000000 implements MigrationInterface {
  name = 'AiAssistantLogRetention1787600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "ai_assistant_log_retention_days" integer NOT NULL DEFAULT 7
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "ai_assistant_log_retention_days"
    `);
  }
}
