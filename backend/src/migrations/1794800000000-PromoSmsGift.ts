import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Aksiya SMS'ining bir martalik sovg'asi (owner 2026-12-06): korxona SMS
 * xabarnomani birinchi ochganda balansga shuncha so'm tushadi. 0 — o'chiq.
 * Rejected: tarifda oylik tekin aksiya kvotasi — bir tugma bilan har oy
 * tugatiladi, xarajat Cleanet'da.
 */
export class PromoSmsGift1794800000000 implements MigrationInterface {
  name = 'PromoSmsGift1794800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "platform_settings" ADD COLUMN IF NOT EXISTS "sms_promo_gift" int NOT NULL DEFAULT 20000`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "platform_settings" DROP COLUMN IF EXISTS "sms_promo_gift"`,
    );
  }
}
