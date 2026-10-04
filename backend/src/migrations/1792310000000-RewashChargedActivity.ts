import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `rewash_charged` — qayta yuvish uchun xodimlardan ushlangan pul va limit
 * holati (bildirishnoma shu hodisadan ketadi). Enum qiymati migratsiyasiz
 * production'da INSERT bosqichida yiqilib, qaytarishning o'zini to'xtatardi.
 * `down()` qiymatni O'CHIRMAYDI — mavjud qatorlar o'qilmas bo'lib qolardi.
 */
export class RewashChargedActivity1792310000000 implements MigrationInterface {
  name = 'RewashChargedActivity1792310000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'rewash_charged'`);
  }

  public async down(): Promise<void> {
    // Ataylab bo'sh — Postgres enum qiymatini olib tashlash xavfli.
  }
}
