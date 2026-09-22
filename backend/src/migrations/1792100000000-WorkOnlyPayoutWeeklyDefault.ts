import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * «Faqat ish» (dona/foiz) xodimlarining to'lov jadvali — yangi korxonada
 * HAFTADA BIR MARTA (dushanba, `payout_weekday = 1`). Mavjud korxonalar
 * tanlovi tegilmaydi: `monthly` ataylab tanlanganmi yoki eski defaultmi —
 * farqlab bo'lmaydi, jimgina o'zgartirish to'lov kunini surib yuborardi.
 */
export class WorkOnlyPayoutWeeklyDefault1792100000000 implements MigrationInterface {
  name = 'WorkOnlyPayoutWeeklyDefault1792100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
        ALTER COLUMN "work_only_payout_rhythm" SET DEFAULT 'weekly'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
        ALTER COLUMN "work_only_payout_rhythm" SET DEFAULT 'monthly'
    `);
  }
}
