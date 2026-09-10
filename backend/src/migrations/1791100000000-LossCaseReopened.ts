import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yo'qotish ishini qayta ochish hodisasi.
 *
 * Postgres enum qiymati migratsiyasiz production'da INSERT yiqiladi —
 * lokalda `DB_SYNCHRONIZE=true` yashirib qo'yadi.
 */
export class LossCaseReopened1791100000000 implements MigrationInterface {
  name = 'LossCaseReopened1791100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'loss_case_reopened'
    `);
  }

  public async down(): Promise<void> {
    // Postgres enum qiymatini olib tashlash mavjud qatorlarni o'qilmas
    // qilib qo'yadi — down() ataylab bo'sh.
  }
}
