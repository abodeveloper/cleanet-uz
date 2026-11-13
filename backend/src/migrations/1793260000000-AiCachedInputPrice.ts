import { MigrationInterface, QueryRunner } from 'typeorm';

/** Suhbat modeli: keshdan o'qilgan kirish tokeni narxi (ixtiyoriy). */
export class AiCachedInputPrice1793260000000 implements MigrationInterface {
  name = 'AiCachedInputPrice1793260000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "platform_settings" ADD COLUMN IF NOT EXISTS "ai_price_cached_input_per_m" numeric(10,4)`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "platform_settings" DROP COLUMN IF EXISTS "ai_price_cached_input_per_m"`,
    );
  }
}
