import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Gemini narxi alohida: asosiy provayder Claude/DeepInfra bo'lganda ham
 * ovoz Gemini'da ishlaydi. Ilgari bitta umumiy narx hamma modelga
 * qo'llanib, ovoz sarfi boshqa model narxi bilan hisoblanardi.
 */
export class AiGeminiPrice1793230000000 implements MigrationInterface {
  name = 'AiGeminiPrice1793230000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        ADD COLUMN IF NOT EXISTS "ai_gemini_price_input_per_m" numeric(10,4),
        ADD COLUMN IF NOT EXISTS "ai_gemini_price_output_per_m" numeric(10,4)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
        DROP COLUMN IF EXISTS "ai_gemini_price_output_per_m",
        DROP COLUMN IF EXISTS "ai_gemini_price_input_per_m"
    `);
  }
}
