import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Azure Speech (STT + TTS): platforma kaliti/region, TTS ishi (provayder,
 * ovoz, narx). Gemini STT qoladi — super admin tanlaydi. Korxona BYOK
 * uchun companies jadvalida ham kalit+region.
 */
export class AzureSpeech1797900000000 implements MigrationInterface {
  name = 'AzureSpeech1797900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        ADD COLUMN IF NOT EXISTS "azure_speech_api_key" varchar(512),
        ADD COLUMN IF NOT EXISTS "azure_speech_region" varchar(40),
        ADD COLUMN IF NOT EXISTS "ai_tts_provider" varchar(20) NOT NULL DEFAULT 'off',
        ADD COLUMN IF NOT EXISTS "ai_tts_model" varchar(80),
        ADD COLUMN IF NOT EXISTS "ai_tts_price_input_per_m" numeric(10,4)
    `);
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "ai_azure_speech_api_key" varchar(512),
        ADD COLUMN IF NOT EXISTS "ai_azure_speech_region" varchar(40)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        DROP COLUMN IF EXISTS "ai_azure_speech_region",
        DROP COLUMN IF EXISTS "ai_azure_speech_api_key"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        DROP COLUMN IF EXISTS "ai_tts_price_input_per_m",
        DROP COLUMN IF EXISTS "ai_tts_model",
        DROP COLUMN IF EXISTS "ai_tts_provider",
        DROP COLUMN IF EXISTS "azure_speech_region",
        DROP COLUMN IF EXISTS "azure_speech_api_key"
    `);
  }
}
