import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * «Oyda ikki marta» (`semi_monthly`) to'lov jadvali olib tashlandi:
 * oylikchiga pul oyda BIR marta, undan oldingisi — avans. Shu jadvalni
 * tanlagan korxona «oyda bir marta» ga o'tadi (eng yaqin ma'no — oylik
 * to'lov sanasi saqlanadi). Enum qiymati Postgres'da qoladi.
 */
export class DropSemiMonthlyPayout1792110000000 implements MigrationInterface {
  name = 'DropSemiMonthlyPayout1792110000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "payroll_settings"
         SET "work_only_payout_rhythm" = 'monthly'
       WHERE "work_only_payout_rhythm" = 'semi_monthly'
    `);
  }

  public async down(): Promise<void> {
    // Qaytarib bo'lmaydi: qaysi korxona «oyda ikki marta» tanlagani saqlanmaydi.
  }
}
