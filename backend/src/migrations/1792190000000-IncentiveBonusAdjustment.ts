import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Rag'bat — o'z KUNIGA tushadigan mukofot (`payroll_adjustments`).
 *
 * Ilgari rag'bat ish yozuviga (`order_item_work_logs.bonus_unit_rate`)
 * yozilar va buyurtma yopilganda tushardi: natijada u «Yakunlanishi
 * kutilmoqda» qismida, buyurtmalar ichiga bo'linib turar, hisoblangan
 * kunida esa hech narsa ko'rinmasdi. Rag'bat buyurtma ishi emas — jamoaning
 * kunlik natijasi, shuning uchun u boshqa mukofotlar kabi darhol yoziladi.
 * `bonus_unit_rate` / `incentive_award_id` ustunlari endi o'qilmaydi.
 */
export class IncentiveBonusAdjustment1792190000000 implements MigrationInterface {
  name = 'IncentiveBonusAdjustment1792190000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payroll_adjustments" ADD COLUMN IF NOT EXISTS "incentive_award_id" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_payroll_adjustments_incentive_award" ON "payroll_adjustments" ("incentive_award_id") WHERE "incentive_award_id" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_payroll_adjustments_incentive_award"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payroll_adjustments" DROP COLUMN IF EXISTS "incentive_award_id"`,
    );
  }
}
