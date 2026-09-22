import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Asosiy maosh bo‘lmasligi mumkin — faqat bajarilgan ish uchun haq.
 * Eski «oylik + 0 so‘m» qatorlari `none` ga o‘tkaziladi: ular allaqachon
 * baza qo‘shmas edi, lekin UI «oylik» deb yolg‘on ko‘rsatardi.
 */
export class CompensationWageTypeNone1791930000000
  implements MigrationInterface
{
  name = 'CompensationWageTypeNone1791930000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."compensation_plans_wage_type_enum"
        ADD VALUE IF NOT EXISTS 'none'
    `);
    // Postgres yangi enum qiymatini o'sha tranzaksiyada ishlatishga yo'l
    // qo'ymaydi ("New enum values must be committed before they can be
    // used"), shuning uchun shu yerda joriy tranzaksiyani yopib, TypeORM
    // (har migratsiya alohida tranzaksiyada — `-t each`) oxirida commit
    // qila oladigan yangi tranzaksiya ochamiz.
    await queryRunner.query(`COMMIT`);
    await queryRunner.query(`BEGIN`);
    await queryRunner.query(`
      UPDATE "compensation_plans"
      SET "wage_type" = 'none'
      WHERE "wage_type" = 'monthly'
        AND "base_monthly" = 0
        AND "daily_rate" = 0
    `);
  }

  public async down(): Promise<void> {
    // PG enum qiymatini olib tashlash xavfli — no-op
  }
}
