import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * To'lov ritmi — pul QACHON beriladi.
 *
 * Uchinchi, MUSTAQIL o'q: haq turi (`wage_type`) qancha ishlab topishini,
 * hisob davri buxgalteriya qachon yozishini aytadi, ritm esa kassir qaysi
 * kuni pul berishini. Ilgari bunday tushuncha umuman yo'q edi va shuning
 * uchun «kunlik tarif olib oyda bir marta oladigan» xodimni tizimda
 * ifodalab bo'lmasdi.
 *
 * Default `monthly` — bugungi xatti-harakat: korxonalar oyni yopib,
 * shundan keyin to'laydi. Ritm hech qanday summani qayta hisoblamaydi,
 * shuning uchun eski qatorlarga tegilmaydi.
 *
 * KUN korxonada (`payroll_settings`), ritm esa XODIMDA: bir sexda odatda
 * bitta to'lov kuni bo'ladi, lekin xodimlar turli ritmda oladi.
 */
export class PayoutRhythm1792020000000 implements MigrationInterface {
  name = 'PayoutRhythm1792020000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'compensation_plans_payout_rhythm_enum'
        ) THEN
          CREATE TYPE "public"."compensation_plans_payout_rhythm_enum" AS ENUM (
            'daily', 'weekly', 'semi_monthly', 'monthly', 'on_demand'
          );
        END IF;
      END $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "compensation_plans"
      ADD COLUMN IF NOT EXISTS "payout_rhythm"
        "public"."compensation_plans_payout_rhythm_enum"
        NOT NULL DEFAULT 'monthly'
    `);

    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
      ADD COLUMN IF NOT EXISTS "payout_weekday" integer NOT NULL DEFAULT 1
    `);
    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
      ADD COLUMN IF NOT EXISTS "payout_day" integer NOT NULL DEFAULT 5
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings" DROP COLUMN IF EXISTS "payout_day"
    `);
    await queryRunner.query(`
      ALTER TABLE "payroll_settings" DROP COLUMN IF EXISTS "payout_weekday"
    `);
    await queryRunner.query(`
      ALTER TABLE "compensation_plans" DROP COLUMN IF EXISTS "payout_rhythm"
    `);
    await queryRunner.query(`
      DROP TYPE IF EXISTS "public"."compensation_plans_payout_rhythm_enum"
    `);
  }
}
