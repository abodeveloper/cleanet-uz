import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Rag'bat natijasi endi DAVR bo'yicha (kun / hafta / oy): `day_key` — davr
 * boshi, `period_to` — davr oxiri. Mavjud kunlik natijalarda ikkalasi bir
 * xil kun.
 */
export class IncentivePeriodTo1792260000000 implements MigrationInterface {
  name = 'IncentivePeriodTo1792260000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "incentive_days" ADD COLUMN IF NOT EXISTS "period_to" date`,
    );
    await queryRunner.query(
      `UPDATE "incentive_days" SET "period_to" = "day_key" WHERE "period_to" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "incentive_days" DROP COLUMN IF EXISTS "period_to"`,
    );
  }
}
