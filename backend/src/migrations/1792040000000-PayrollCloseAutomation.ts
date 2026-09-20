import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Oylikni yopishni avtomatlashtirish sozlamalari.
 *
 * `close_reminder_enabled` (default TRUE) — o'tgan oy yopilmagan bo'lsa
 * eslatma. «Defaultlar bugungi xatti-harakat» qoidasidan ataylab
 * qilingan istisno: eslatma birorta oqimni o'zgartirmaydi, faqat xabar
 * beradi. Ilgari yopish vaqti kelganini tizimda HECH KIM aytmasdi va
 * aynan shu «qo'lda yopish» hissini tug'dirardi.
 *
 * `auto_close_enabled` (default FALSE) — tizim o'zi yopadi. Opt-in,
 * chunki yopish moliyaviy yozuv yaratadi: SALARY xarajati, defter va
 * ish yozuvlarini «to'langan» deb belgilash.
 */
export class PayrollCloseAutomation1792040000000 implements MigrationInterface {
  name = 'PayrollCloseAutomation1792040000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
      ADD COLUMN IF NOT EXISTS "close_reminder_enabled" boolean NOT NULL DEFAULT true
    `);
    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
      ADD COLUMN IF NOT EXISTS "auto_close_enabled" boolean NOT NULL DEFAULT false
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings" DROP COLUMN IF EXISTS "auto_close_enabled"
    `);
    await queryRunner.query(`
      ALTER TABLE "payroll_settings" DROP COLUMN IF EXISTS "close_reminder_enabled"
    `);
  }
}
