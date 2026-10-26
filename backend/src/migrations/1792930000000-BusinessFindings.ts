import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Biznes tahlili topilmalari — hayot sikli bilan (ochiq / hal bo'ldi,
 * «Ko'rdim»). Bitta tekshiruvga korxonada bitta ochiq qator.
 */
export class BusinessFindings1792930000000 implements MigrationInterface {
  name = 'BusinessFindings1792930000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "business_findings" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "check_id" character varying(40) NOT NULL,
        "area" character varying(20) NOT NULL,
        "severity" character varying(10) NOT NULL,
        "status" character varying(10) NOT NULL DEFAULT 'open',
        "title" character varying(300) NOT NULL,
        "facts" jsonb NOT NULL DEFAULT '[]',
        "action" character varying(500) NOT NULL DEFAULT '',
        "href" character varying(200),
        "first_seen_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "last_seen_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "resolved_at" TIMESTAMP WITH TIME ZONE,
        "acknowledged_at" TIMESTAMP WITH TIME ZONE,
        "acknowledged_by_id" uuid,
        CONSTRAINT "PK_business_findings" PRIMARY KEY ("id"),
        CONSTRAINT "FK_business_findings_ack_by" FOREIGN KEY ("acknowledged_by_id")
          REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_business_findings_open"
        ON "business_findings" ("company_id", "check_id") WHERE "status" = 'open'
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_business_findings_company_status"
        ON "business_findings" ("company_id", "status")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "business_findings"`);
  }
}
