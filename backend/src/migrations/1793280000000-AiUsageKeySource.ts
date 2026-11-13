import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * AI sarfi KALIT MANBASI bo'yicha ajraladi (`platform` | `own`).
 *
 * Ilgari bitta qatorda edi: korxona oy o'rtasigacha o'z kaliti bilan
 * ishlab Cleanet kalitiga qaytsa, o'z kalitidagi sarf ham Cleanet oylik
 * hisobiga qo'shilib xodimlarni to'xtatardi. Eski qatorlar `platform`
 * bo'lib qoladi — qaysi kalit ishlatilgani taxmin qilinmaydi.
 */
export class AiUsageKeySource1793280000000 implements MigrationInterface {
  name = 'AiUsageKeySource1793280000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ai_usage_days" ADD COLUMN IF NOT EXISTS "key_source" varchar(16) NOT NULL DEFAULT 'platform'`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_ai_usage_days_user_day"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ai_usage_days_user_day_source" ON "ai_usage_days" ("company_id", "user_id", "day", "key_source")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_ai_usage_days_user_day_source"`,
    );
    // Bitta unikal qator qolishi uchun shu kunning `own` qatori O'CHIRILADI
    // (platforma qatori bo'lsa) — o'z kalitidagi sarf Cleanet hisobiga kirmasin.
    await queryRunner.query(
      `DELETE FROM "ai_usage_days" a USING "ai_usage_days" b
        WHERE a.key_source = 'own' AND b.key_source = 'platform'
          AND a.company_id = b.company_id AND a.user_id = b.user_id AND a.day = b.day`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ai_usage_days_user_day" ON "ai_usage_days" ("company_id", "user_id", "day")`,
    );
    await queryRunner.query(
      `ALTER TABLE "ai_usage_days" DROP COLUMN IF EXISTS "key_source"`,
    );
  }
}
