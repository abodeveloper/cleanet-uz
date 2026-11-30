import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yangi maosh turi — `daily_fixed` («har kuni yoziladi»). Qiymat ALOHIDA
 * migratsiyada qo'shiladi: Postgres enum'ga qo'shilgan qiymatni o'sha
 * tranzaksiyaning o'zida ishlatib bo'lmaydi (`migration:run -t each` —
 * har migratsiya o'z tranzaksiyasida). Ma'lumot keyingisida ko'chadi
 * (`1792240000000-DailyRateForAll`).
 *
 * `down()` qiymatni O'CHIRMAYDI — enum qiymatini olib tashlash mavjud
 * qatorlarni o'qilmas qilib qo'yadi (docs/agents/notifications/activity-log-and-outbox.md, enum qoidasi).
 */
export class DailyFixedWageType1792230000000 implements MigrationInterface {
  name = 'DailyFixedWageType1792230000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "compensation_plans_wage_type_enum" ADD VALUE IF NOT EXISTS 'daily_fixed'`,
    );
  }

  public async down(): Promise<void> {
    // Ataylab bo'sh.
  }
}
