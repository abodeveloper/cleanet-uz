import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Rag'bat minimumi — o'rtachaning foizi o'rniga QAT'IY m² (default 30).
 *
 * Foiz kun davomida siljir, yuvayotganlar soniga bog'liq bo'lar va
 * xodimga ertalab maqsadini ayta olmasdi. Mavjud versiyalar 30 m² bilan
 * to'ldiriladi; hisoblangan kunlar muzlatilgan (`incentive_days.minimum`)
 * va o'zgarmaydi. `min_share_percent` tarix uchun QOLADI.
 */
export class IncentiveFixedMinimum1792180000000 implements MigrationInterface {
  name = 'IncentiveFixedMinimum1792180000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "incentive_rule_versions" ADD COLUMN IF NOT EXISTS "min_measure" numeric(14,2) NOT NULL DEFAULT 30`,
    );
    await queryRunner.query(
      `ALTER TABLE "incentive_rule_versions" ALTER COLUMN "min_share_percent" SET DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "incentive_rule_versions" DROP COLUMN IF EXISTS "min_measure"`,
    );
    await queryRunner.query(
      `ALTER TABLE "incentive_rule_versions" ALTER COLUMN "min_share_percent" SET DEFAULT 60`,
    );
  }
}
