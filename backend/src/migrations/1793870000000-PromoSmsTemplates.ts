import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * SMS xabarnoma: matn (moderatsiya) tarqatmadan ALOHIDA — `promo_sms_templates`
 * (rahbar qarori, 2026-11-29; Eskiz «Mening matnlarim» naqshi). Tarqatma
 * tasdiqlangan matnga ishora qiladi va nusxasini saqlaydi. Qoralama tarqatma
 * yo'q — mavjud qoralamalar (hech narsa yubormagan) o'chiriladi.
 */
export class PromoSmsTemplates1793870000000 implements MigrationInterface {
  name = 'PromoSmsTemplates1793870000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "promo_sms_templates" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "text" varchar(400) NOT NULL,
        "full_text" varchar(500),
        "moderation" varchar(16),
        "moderation_raw" varchar(32),
        "submitted_at" timestamptz,
        "created_by_id" uuid,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_promo_sms_templates" PRIMARY KEY ("id"),
        CONSTRAINT "FK_promo_sms_templates_company" FOREIGN KEY ("company_id")
          REFERENCES "companies"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_promo_sms_templates_company" ON "promo_sms_templates" ("company_id", "created_at")
    `);
    await queryRunner.query(`
      INSERT INTO "promo_sms_templates" (company_id, text, full_text, moderation, moderation_raw, submitted_at, created_by_id, created_at)
      SELECT company_id, text, full_text, moderation, moderation_raw, submitted_at, created_by_id, created_at
        FROM "promo_sms_campaigns" WHERE text IS NOT NULL AND moderation IS NOT NULL
    `);
    await queryRunner.query(`DELETE FROM "promo_sms_campaigns" WHERE status = 'draft'`);
    await queryRunner.query(`
      ALTER TABLE "promo_sms_campaigns"
        ADD COLUMN IF NOT EXISTS "template_id" uuid,
        DROP COLUMN IF EXISTS "moderation",
        DROP COLUMN IF EXISTS "moderation_raw",
        DROP COLUMN IF EXISTS "submitted_at",
        ALTER COLUMN "status" SET DEFAULT 'scheduled'
    `);
    await queryRunner.query(`
      ALTER TABLE "promo_sms_campaigns" ADD CONSTRAINT "FK_promo_sms_campaigns_template"
        FOREIGN KEY ("template_id") REFERENCES "promo_sms_templates"("id") ON DELETE SET NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "promo_sms_campaigns" DROP CONSTRAINT IF EXISTS "FK_promo_sms_campaigns_template"`);
    await queryRunner.query(`ALTER TABLE "promo_sms_campaigns" DROP COLUMN IF EXISTS "template_id"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "promo_sms_templates"`);
  }
}
