import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Click komissiyasi (foiz) — super admin «SMS xizmati → Sozlamalar» da
 * kiritadi; «Foyda» bloki SMS to'ldirishlaridan shuncha ayiradi (owner
 * 2026-12-07: «hamma narsani inobatga ol»). `NULL` — kiritilmagan: qator
 * «foiz kiritilmagan» deb chiqadi. Rejected: Click hisobotidan avtomatik
 * olish — merchant API komissiyani bermaydi.
 */
export class ClickFeePct1796000000000 implements MigrationInterface {
  name = 'ClickFeePct1796000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "platform_settings" ADD COLUMN IF NOT EXISTS "click_fee_pct" decimal(5,2)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "platform_settings" DROP COLUMN IF EXISTS "click_fee_pct"`,
    );
  }
}
