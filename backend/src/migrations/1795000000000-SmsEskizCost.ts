import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Eskiz tannarxi (ustamasiz) — balansdan yechilgan SMS va xabarnomada yakun
 * paytida yoziladi. Super admin «SMS xizmati» Cleanet daromadini (yechilgan −
 * tannarx) shundan hisoblaydi (owner 2026-12-07: «nega super admin ko'rolmaydi
 * qancha daromad kelayotganini»). `NULL` — eski yozuv yoki narx aniqlanmay
 * taxmin qolgan: ekran tannarxni ustamadan taxminiy chiqaradi.
 * Rejected: faqat ustamadan hisoblash — ustama yakun va hisobot orasida
 * o'zgarsa daromad jim noto'g'ri bo'lardi.
 */
export class SmsEskizCost1795000000000 implements MigrationInterface {
  name = 'SmsEskizCost1795000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "sms_messages" ADD COLUMN IF NOT EXISTS "eskiz_cost" decimal(12,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "promo_sms_campaigns" ADD COLUMN IF NOT EXISTS "eskiz_cost" int`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "promo_sms_campaigns" DROP COLUMN IF EXISTS "eskiz_cost"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sms_messages" DROP COLUMN IF EXISTS "eskiz_cost"`,
    );
  }
}
