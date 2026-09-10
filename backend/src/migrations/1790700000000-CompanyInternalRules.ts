import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Korxona ichki tartib-qoidalari.
 *
 * `company_rule_sections` — faqat KORXONA O'ZGARTIRGAN bo'limlar. Shablon
 * (`common/rules/default-rulebook.ts`) bazaga seed QILINMAYDI: sozlanmagan
 * korxonada jadval bo'sh turadi va o'qishda shablon qaytadi. Shu sababli
 * migratsiya minglab qator yozmaydi va shablon yaxshilanganda tegilmagan
 * bo'limlar o'z-o'zidan yangilanadi.
 *
 * `internal_rules_enabled` defaulti `true` — modul faqat matn ko'rsatadi,
 * hech qanday oqimni o'zgartirmaydi.
 */
export class CompanyInternalRules1790700000000 implements MigrationInterface {
  name = 'CompanyInternalRules1790700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "internal_rules_enabled" BOOLEAN NOT NULL DEFAULT true,
        ADD COLUMN IF NOT EXISTS "rules_version" INTEGER NOT NULL DEFAULT 1
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "company_rule_sections" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "key" character varying(64) NOT NULL,
        "title" character varying(200),
        "body" text,
        "roles" text[],
        "sort_order" integer,
        "is_hidden" boolean NOT NULL DEFAULT false,
        "origin" character varying(16) NOT NULL DEFAULT 'template',
        "updated_by_id" uuid,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "pk_company_rule_sections" PRIMARY KEY ("id")
      )
    `);

    // Bir korxonada bitta kalit bir marta: override qatori takrorlanmaydi.
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "uq_company_rule_sections_company_key"
        ON "company_rule_sections" ("company_id", "key")
    `);

    await queryRunner.query(`
      ALTER TABLE "company_rule_sections"
        DROP CONSTRAINT IF EXISTS "fk_company_rule_sections_company"
    `);
    await queryRunner.query(`
      ALTER TABLE "company_rule_sections"
        ADD CONSTRAINT "fk_company_rule_sections_company"
        FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE
    `);

    // Qoidalar tahriri domain audit'ga tushadi — yangi entity turi.
    await queryRunner.query(`
      ALTER TYPE "public"."domain_audit_entity_type_enum"
        ADD VALUE IF NOT EXISTS 'company_rules'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "company_rule_sections"`);
    await queryRunner.query(`
      ALTER TABLE "companies"
        DROP COLUMN IF EXISTS "internal_rules_enabled",
        DROP COLUMN IF EXISTS "rules_version"
    `);
  }
}
