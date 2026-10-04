import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qayta yuvish jarimasining ODATIY rejimi — «Limit + jarima» (oyiga 3 tasi
 * bepul, undan keyin jarima). Ilgari odatiy «Har biriga» edi.
 *
 * Mavjud korxonalardan faqat qoidaga HECH TEGMAGANLARI ko'chiriladi:
 * jarima o'chiq, rejim «Har biriga» va limit 0 — bu ustunlarning eski
 * default qiymati. Jarimani yoqib qo'ygan korxona o'z tanlovida qoladi
 * (ularning qoidasini jimgina o'zgartirish xodim puliga ta'sir qilardi).
 */
export class RewashDefaultFreeQuota1792290000000 implements MigrationInterface {
  name = 'RewashDefaultFreeQuota1792290000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payroll_settings" ALTER COLUMN "rewash_penalty_mode" SET DEFAULT 'free_quota'`,
    );
    await queryRunner.query(
      `ALTER TABLE "payroll_settings" ALTER COLUMN "rewash_free_quota" SET DEFAULT 3`,
    );
    await queryRunner.query(
      `UPDATE "payroll_settings"
          SET "rewash_penalty_mode" = 'free_quota', "rewash_free_quota" = 3
        WHERE "rewash_penalty_enabled" = false
          AND "rewash_penalty_mode" = 'per_return'
          AND "rewash_free_quota" = 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payroll_settings" ALTER COLUMN "rewash_penalty_mode" SET DEFAULT 'per_return'`,
    );
    await queryRunner.query(
      `ALTER TABLE "payroll_settings" ALTER COLUMN "rewash_free_quota" SET DEFAULT 0`,
    );
  }
}
