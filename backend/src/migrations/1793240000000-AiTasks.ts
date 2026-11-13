import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * AI ishlari: qidiruv (embedding) va ovoz — har biri o'z provayderi, modeli
 * va narxi bilan (`ai-tasks.ts`). Default `gemini` — bugungi xatti-harakat.
 * `ai_gemini_price_*` (Gemini — ovoz narxi) ovoz narxiga qayta nomlanadi:
 * kiritilgan qiymat yo'qolmaydi.
 */
export class AiTasks1793240000000 implements MigrationInterface {
  name = 'AiTasks1793240000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        ADD COLUMN IF NOT EXISTS "ai_embed_provider" varchar(20) NOT NULL DEFAULT 'gemini',
        ADD COLUMN IF NOT EXISTS "ai_embed_model" varchar(160),
        ADD COLUMN IF NOT EXISTS "ai_speech_provider" varchar(20) NOT NULL DEFAULT 'gemini',
        ADD COLUMN IF NOT EXISTS "ai_speech_model" varchar(160),
        ADD COLUMN IF NOT EXISTS "ai_embed_price_input_per_m" numeric(10,4)
    `);
    // Gemini (ovoz) narxi → ovoz narxi. Ustun yo'q bo'lsa (yangi baza) — qo'shiladi.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'platform_settings'
                     AND column_name = 'ai_gemini_price_input_per_m') THEN
          ALTER TABLE "platform_settings"
            RENAME COLUMN "ai_gemini_price_input_per_m" TO "ai_speech_price_input_per_m";
          ALTER TABLE "platform_settings"
            RENAME COLUMN "ai_gemini_price_output_per_m" TO "ai_speech_price_output_per_m";
        ELSE
          ALTER TABLE "platform_settings"
            ADD COLUMN IF NOT EXISTS "ai_speech_price_input_per_m" numeric(10,4),
            ADD COLUMN IF NOT EXISTS "ai_speech_price_output_per_m" numeric(10,4);
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        RENAME COLUMN "ai_speech_price_input_per_m" TO "ai_gemini_price_input_per_m"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        RENAME COLUMN "ai_speech_price_output_per_m" TO "ai_gemini_price_output_per_m"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        DROP COLUMN IF EXISTS "ai_embed_price_input_per_m",
        DROP COLUMN IF EXISTS "ai_speech_model",
        DROP COLUMN IF EXISTS "ai_speech_provider",
        DROP COLUMN IF EXISTS "ai_embed_model",
        DROP COLUMN IF EXISTS "ai_embed_provider"
    `);
  }
}
