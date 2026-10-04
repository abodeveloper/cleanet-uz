import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Rag'bat qoidasi o'lchovlari: yangi sanoq turlari (qadoqlash, joyida
 * yuvish, haydovchi buyurtmalari), davrlar (hafta, oy) va qat'iy summali
 * mukofot. Enum qiymatlari ALOHIDA migratsiyada — Postgres yangi qiymatni
 * o'sha tranzaksiyada ishlata olmaydi. `down()` da O'CHIRILMAYDI (mavjud
 * qatorlar o'qilmas bo'lib qolardi).
 */
export class IncentiveDimensionsEnum1792250000000 implements MigrationInterface {
  name = 'IncentiveDimensionsEnum1792250000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const v of ['packed_area', 'on_site_area', 'driver_orders']) {
      await queryRunner.query(
        `ALTER TYPE "incentive_rules_metric_enum" ADD VALUE IF NOT EXISTS '${v}'`,
      );
    }
    for (const v of ['week', 'month']) {
      await queryRunner.query(
        `ALTER TYPE "incentive_rules_period_enum" ADD VALUE IF NOT EXISTS '${v}'`,
      );
    }
    await queryRunner.query(
      `ALTER TYPE "incentive_rules_reward_kind_enum" ADD VALUE IF NOT EXISTS 'fixed'`,
    );
  }

  public async down(): Promise<void> {
    // Enum qiymatlari olib tashlanmaydi.
  }
}
