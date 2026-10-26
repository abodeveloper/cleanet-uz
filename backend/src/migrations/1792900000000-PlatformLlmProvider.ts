import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * AI yordamchi provayderini tanlash (Gemini yoki Claude) va Claude kaliti.
 * Kalit ustunlari kengaytiriladi: endi qiymat shifrlangan holda yoziladi
 * (`enc:v1:` + base64) va ochiq kalitdan uzunroq.
 */
export class PlatformLlmProvider1792900000000 implements MigrationInterface {
  name = 'PlatformLlmProvider1792900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        ADD COLUMN IF NOT EXISTS "llm_provider" character varying(20) NOT NULL DEFAULT 'gemini',
        ADD COLUMN IF NOT EXISTS "anthropic_api_key" character varying(512),
        ADD COLUMN IF NOT EXISTS "anthropic_model" character varying(80),
        ALTER COLUMN "gemini_api_key" TYPE character varying(512)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        DROP COLUMN IF EXISTS "anthropic_model",
        DROP COLUMN IF EXISTS "anthropic_api_key",
        DROP COLUMN IF EXISTS "llm_provider"
    `);
  }
}
