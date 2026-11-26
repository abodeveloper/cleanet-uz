import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mijozga SMS kimga: standart — faqat Telegramda bo'lmagan mijozga
 * (bugungi xatti-harakat); yoqilsa Telegramdagi mijozga ham.
 */
export class SmsAlsoTelegram1793740000000 implements MigrationInterface {
  name = 'SmsAlsoTelegram1793740000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "customer_sms_also_telegram" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "customer_sms_also_telegram"`,
    );
  }
}
