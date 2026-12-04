import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tariflar (2-bosqich, ADR 0011): `company_plans` + korxonaga `plan_code` va
 * super admin qo'shimchalari (`entitlement_overrides`). Hozirgi HAMMA korxona
 * «Asosiy» tarifga tushadi — unda hamma funksiya bor, xatti-harakat
 * o'zgarmaydi. Funksiya ro'yxati shu kungi `COMPANY_FEATURES` (qotirilgan:
 * migratsiya kodga bog'lanmaydi).
 */
export class CompanyPlans1794200000000 implements MigrationInterface {
  name = 'CompanyPlans1794200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "company_plans" (
        "code" varchar(32) NOT NULL,
        "name" varchar(60) NOT NULL,
        "monthly_price" numeric(12,2),
        "features" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "sort_order" int NOT NULL DEFAULT 0,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_company_plans" PRIMARY KEY ("code")
      )
    `);
    await queryRunner.query(`
      INSERT INTO "company_plans" ("code", "name", "features", "sort_order")
      VALUES ('basic', 'Asosiy', '["ai_assistant","customer_bot","bot_ordering","customer_bot_ai","kabinet","instagram","instagram_ai","customer_sms","promo_sms","face_login","attendance","telephony","click_online"]'::jsonb, 0)
      ON CONFLICT ("code") DO NOTHING
    `);
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "plan_code" varchar(32) NOT NULL DEFAULT 'basic'`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "entitlement_overrides" jsonb NOT NULL DEFAULT '{}'::jsonb`,
    );
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "companies" ADD CONSTRAINT "FK_companies_plan"
          FOREIGN KEY ("plan_code") REFERENCES "company_plans"("code")
          ON UPDATE CASCADE ON DELETE RESTRICT;
      EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" DROP CONSTRAINT IF EXISTS "FK_companies_plan"`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "entitlement_overrides"`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "plan_code"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "company_plans"`);
  }
}
