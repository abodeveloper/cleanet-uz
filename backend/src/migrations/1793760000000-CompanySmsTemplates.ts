import { MigrationInterface, QueryRunner } from 'typeorm';

/** Korxonaning o'z SMS shablonlari (kod SMS'i — nomi qotirilgan). */
export class CompanySmsTemplates1793760000000 implements MigrationInterface {
  name = 'CompanySmsTemplates1793760000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS "company_sms_templates" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "company_id" uuid NOT NULL,
        "kind" varchar(20) NOT NULL,
        "text" varchar(500) NOT NULL,
        "state" varchar(12) NOT NULL DEFAULT 'pending',
        "eskiz_id" varchar(32),
        "eskiz_status" varchar(32),
        "submitted_at" TIMESTAMP WITH TIME ZONE,
        "checked_at" TIMESTAMP WITH TIME ZONE,
        "error" varchar(300),
        CONSTRAINT "PK_company_sms_templates" PRIMARY KEY ("id")
      )
    `);
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_company_sms_templates_kind" ON "company_sms_templates" ("company_id", "kind")`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "company_sms_templates"`);
  }
}
