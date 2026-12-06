import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bir mijozga 30 kunda nechta xabarnoma SMS'i — sozlama (owner 2026-12-06:
 * «admin paneldan o'zgartirsa bo'ladimi?»). Umumiy son super admin'da
 * (standart 2), korxonaga alohida — `companies` da (`NULL` — umumiy).
 * Rejected: rahbarning o'zi o'zgartirishi — spam xavfi hamma korxonalarning
 * umumiy Cleanet Eskiz hisobiga tushadi.
 */
export class PromoSmsMonthlyMax1794900000000 implements MigrationInterface {
  name = 'PromoSmsMonthlyMax1794900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "platform_settings" ADD COLUMN IF NOT EXISTS "sms_promo_monthly_max" int NOT NULL DEFAULT 2`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "sms_promo_monthly_max" int`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "sms_promo_monthly_max"`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_settings" DROP COLUMN IF EXISTS "sms_promo_monthly_max"`,
    );
  }
}
