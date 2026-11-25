import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * SMS boshqaruvi: platformaning umumiy o'chirgichi, korxonaga super admin
 * ruxsati va alohida oylik chegara, korxona tanlaydigan SMS guruhlari.
 */
export class SmsPolicy1793730000000 implements MigrationInterface {
  name = 'SmsPolicy1793730000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "platform_settings" ADD COLUMN IF NOT EXISTS "sms_enabled" boolean NOT NULL DEFAULT true`,
    );
    await q.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "sms_allowed" boolean NOT NULL DEFAULT true`,
    );
    await q.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "sms_monthly_limit" int`,
    );
    await q.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "customer_sms_groups" jsonb`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "companies" DROP COLUMN IF EXISTS "customer_sms_groups"`);
    await q.query(`ALTER TABLE "companies" DROP COLUMN IF EXISTS "sms_monthly_limit"`);
    await q.query(`ALTER TABLE "companies" DROP COLUMN IF EXISTS "sms_allowed"`);
    await q.query(`ALTER TABLE "platform_settings" DROP COLUMN IF EXISTS "sms_enabled"`);
  }
}
