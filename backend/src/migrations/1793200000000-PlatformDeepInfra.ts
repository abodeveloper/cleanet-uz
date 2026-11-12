import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * DeepInfra LLM provayderi (OpenAI-compatible). Model nomi erkin matn —
 * DeepSeek / Qwen / Llama sozlamada almashtiriladi, kod o‘zgarmaydi.
 */
export class PlatformDeepInfra1793200000000 implements MigrationInterface {
  name = 'PlatformDeepInfra1793200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        ADD COLUMN IF NOT EXISTS "deepinfra_api_key" character varying(512),
        ADD COLUMN IF NOT EXISTS "deepinfra_model" character varying(160)
    `);
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "ai_deepinfra_api_key" character varying(512),
        ADD COLUMN IF NOT EXISTS "ai_deepinfra_model" character varying(160)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        DROP COLUMN IF EXISTS "ai_deepinfra_model",
        DROP COLUMN IF EXISTS "ai_deepinfra_api_key"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        DROP COLUMN IF EXISTS "deepinfra_model",
        DROP COLUMN IF EXISTS "deepinfra_api_key"
    `);
  }
}
