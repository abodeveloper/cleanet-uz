import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * To'lov ritmi endi default bo'yicha MAOSH TURIDAN kelib chiqadi.
 *
 * Ilgari `payout_rhythm` NOT NULL va default `monthly` edi: kunlik ishchi
 * ham «oyda bir marta» bo'lib turar, rahbar esa har birini qo'lda
 * o'zgartirishi kerak edi. Endi `NULL` = «Maosh turiga qarab»: kunlik —
 * har kuni, oylik — oyda bir marta, «faqat ish» — korxona sozlamasidan
 * (`payroll_settings.work_only_payout_rhythm`).
 *
 * Mavjud `monthly` qiymatlar NULL ga o'tkaziladi: ular odam TANLOVI emas,
 * ustunning default qiymati edi (ritm bir kun oldin paydo bo'lgan).
 * Oylik xodimda natija o'zgarmaydi, kunlik xodim esa to'g'ri ritmga o'tadi.
 * Qo'lda tanlangan boshqa ritmlar (daily/weekly/semi_monthly) tegilmaydi.
 *
 * `on_demand` ham NULL ga o'tadi — u tanlovdan olib tashlandi: istalgan
 * xodimga istalgan kuni pul berish baribir mumkin, bu variant aslida
 * «ro'yxatda chiqmasin» degani edi. Enum qiymati Postgres'da qoladi.
 */
export class PayoutRhythmByWageType1792050000000 implements MigrationInterface {
  name = 'PayoutRhythmByWageType1792050000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "compensation_plans" ALTER COLUMN "payout_rhythm" DROP DEFAULT
    `);
    await queryRunner.query(`
      ALTER TABLE "compensation_plans" ALTER COLUMN "payout_rhythm" DROP NOT NULL
    `);
    await queryRunner.query(`
      UPDATE "compensation_plans" SET "payout_rhythm" = NULL
      WHERE "payout_rhythm" IN ('monthly', 'on_demand')
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'payroll_settings_work_only_payout_rhythm_enum'
        ) THEN
          CREATE TYPE "public"."payroll_settings_work_only_payout_rhythm_enum" AS ENUM (
            'daily', 'weekly', 'semi_monthly', 'monthly', 'on_demand'
          );
        END IF;
      END $$;
    `);
    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
      ADD COLUMN IF NOT EXISTS "work_only_payout_rhythm"
        "public"."payroll_settings_work_only_payout_rhythm_enum"
        NOT NULL DEFAULT 'monthly'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings" DROP COLUMN IF EXISTS "work_only_payout_rhythm"
    `);
    await queryRunner.query(`
      DROP TYPE IF EXISTS "public"."payroll_settings_work_only_payout_rhythm_enum"
    `);
    await queryRunner.query(`
      UPDATE "compensation_plans" SET "payout_rhythm" = 'monthly'
      WHERE "payout_rhythm" IS NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "compensation_plans"
      ALTER COLUMN "payout_rhythm" SET DEFAULT 'monthly',
      ALTER COLUMN "payout_rhythm" SET NOT NULL
    `);
  }
}
