import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Korxona AI kaliti: odatiy — Cleanet (platforma) kaliti; ixtiyoriy —
 * o‘z kaliti. Tanlov alohida (`ai_key_source`); kalitlar tanlov
 * o‘zgarganda o‘chmaydi.
 */
export class CompanyAiKeys1793190000000 implements MigrationInterface {
  name = 'CompanyAiKeys1793190000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "ai_key_source" character varying(20) NOT NULL DEFAULT 'platform',
        ADD COLUMN IF NOT EXISTS "ai_llm_provider" character varying(20) NOT NULL DEFAULT 'gemini',
        ADD COLUMN IF NOT EXISTS "ai_gemini_api_key" character varying(512),
        ADD COLUMN IF NOT EXISTS "ai_gemini_model" character varying(80),
        ADD COLUMN IF NOT EXISTS "ai_anthropic_api_key" character varying(512),
        ADD COLUMN IF NOT EXISTS "ai_anthropic_model" character varying(80)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        DROP COLUMN IF EXISTS "ai_anthropic_model",
        DROP COLUMN IF EXISTS "ai_anthropic_api_key",
        DROP COLUMN IF EXISTS "ai_gemini_model",
        DROP COLUMN IF EXISTS "ai_gemini_api_key",
        DROP COLUMN IF EXISTS "ai_llm_provider",
        DROP COLUMN IF EXISTS "ai_key_source"
    `);
  }
}
