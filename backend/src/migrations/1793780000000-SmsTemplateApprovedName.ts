import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kod shablonidagi nom va oxirgi TASDIQLANGAN nom: nom o'zgarsa yangi
 * shablon tasdiqlanguncha kod SMS'i eski nom bilan ketadi.
 */
export class SmsTemplateApprovedName1793780000000 implements MigrationInterface {
  name = 'SmsTemplateApprovedName1793780000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "company_sms_templates" ADD COLUMN IF NOT EXISTS "name" varchar(30)`,
    );
    await q.query(
      `ALTER TABLE "company_sms_templates" ADD COLUMN IF NOT EXISTS "approved_name" varchar(30)`,
    );
    // Matn «<nom>: …» shaklida — nom shundan.
    await q.query(
      `UPDATE "company_sms_templates" SET "name" = left(split_part("text", ': ', 1), 30) WHERE "name" IS NULL`,
    );
    await q.query(
      `UPDATE "company_sms_templates" SET "approved_name" = "name"
        WHERE "approved_name" IS NULL AND "state" IN ('approved', 'unknown')`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "company_sms_templates" DROP COLUMN IF EXISTS "approved_name"`);
    await q.query(`ALTER TABLE "company_sms_templates" DROP COLUMN IF EXISTS "name"`);
  }
}
