import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qo'lda oylik yopish olib tashlandi — oylar faqat avtomatik muhrlanadi.
 *
 * Yopish pulni harakatlantirmaydi (qoldiq jonli, pul «Berdim» bilan
 * beriladi), ya'ni uni odam bosishi shart emas. Shu sababli:
 * - `auto_close_enabled` / `close_reminder_enabled` — o'chirgichlar
 *   ma'nosiz (tanlov qolmadi);
 * - `companies.action_permissions` dagi `payroll_close` kaliti — «kim
 *   yopadi» degan huquq qolmadi. Qolib ketsa sozlama sahifasida mavjud
 *   bo'lmagan amal uchun eski qiymat yurib yurardi.
 */
export class RemoveManualPayrollClose1792070000000 implements MigrationInterface {
  name = 'RemoveManualPayrollClose1792070000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings" DROP COLUMN IF EXISTS "auto_close_enabled"
    `);
    await queryRunner.query(`
      ALTER TABLE "payroll_settings" DROP COLUMN IF EXISTS "close_reminder_enabled"
    `);
    await queryRunner.query(`
      UPDATE "companies"
      SET "action_permissions" = "action_permissions" - 'payroll_close'
      WHERE "action_permissions" ? 'payroll_close'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
      ADD COLUMN IF NOT EXISTS "auto_close_enabled" boolean NOT NULL DEFAULT true
    `);
    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
      ADD COLUMN IF NOT EXISTS "close_reminder_enabled" boolean NOT NULL DEFAULT true
    `);
  }
}
