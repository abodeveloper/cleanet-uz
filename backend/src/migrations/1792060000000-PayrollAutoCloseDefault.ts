import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Oylikni avtomatik yopish endi DEFAULT holda yoqilgan.
 *
 * Yopish pulni harakatlantirmaydi (qoldiq jonli, pulni kassir «Berdim»
 * bilan beradi) — u faqat buxgalteriya ishi: oylik varaqani muhrlash va
 * ish haqini oy xarajatiga yozish. Uni odam bosishi shart emas edi va
 * aynan shu «yopish nima qiladi?» degan chalkashlikni tug'dirardi.
 *
 * Mavjud `false` qiymatlar `true` ga o'tkaziladi: ustun bir kun oldin
 * paydo bo'lgan va ular odam tanlovi emas, ustun defaulti edi.
 */
export class PayrollAutoCloseDefault1792060000000 implements MigrationInterface {
  name = 'PayrollAutoCloseDefault1792060000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings" ALTER COLUMN "auto_close_enabled" SET DEFAULT true
    `);
    await queryRunner.query(`
      UPDATE "payroll_settings" SET "auto_close_enabled" = true
      WHERE "auto_close_enabled" = false
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings" ALTER COLUMN "auto_close_enabled" SET DEFAULT false
    `);
  }
}
