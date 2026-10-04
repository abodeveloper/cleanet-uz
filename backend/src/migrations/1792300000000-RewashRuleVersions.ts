import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qayta yuvish qoidasi VERSIYALARI (`rewash_rule_versions`).
 *
 * Oy o'rtasidagi o'zgarish limit sanog'ini va o'tgan oylar talqinini
 * chalkashtirardi — endi har qaytarish o'sha paytdagi versiya bilan
 * hisoblanadi. Har korxonaning HOZIRGI qoidasi «boshidan beri» amal
 * qilgan birinchi versiya bo'lib ko'chiriladi, ya'ni hech narsa
 * o'zgarmaydi.
 */
export class RewashRuleVersions1792300000000 implements MigrationInterface {
  name = 'RewashRuleVersions1792300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "rewash_rule_versions_mode_enum" AS ENUM
          ('per_return', 'free_quota', 'rate_threshold', 'flat_if_any');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "rewash_rule_versions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "effective_from" TIMESTAMP WITH TIME ZONE NOT NULL,
        "enabled" boolean NOT NULL DEFAULT false,
        "mode" "rewash_rule_versions_mode_enum" NOT NULL DEFAULT 'free_quota',
        "amount" numeric(12,2) NOT NULL DEFAULT 0,
        "free_quota" integer NOT NULL DEFAULT 3,
        "internal_washer_percent" numeric(6,3) NOT NULL DEFAULT 100,
        "client_washer_percent" numeric(6,3) NOT NULL DEFAULT 60,
        "created_by_id" uuid,
        "cancelled_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_rewash_rule_versions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_rewash_rule_versions_created_by" FOREIGN KEY ("created_by_id")
          REFERENCES "users"("id") ON DELETE SET NULL
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_rewash_rule_versions_company_from" ON "rewash_rule_versions" ("company_id", "effective_from")`,
    );
    await queryRunner.query(`
      INSERT INTO "rewash_rule_versions"
        ("company_id", "effective_from", "enabled", "mode", "amount", "free_quota",
         "internal_washer_percent", "client_washer_percent")
      SELECT s."company_id", 'epoch'::timestamptz, s."rewash_penalty_enabled",
             (CASE WHEN s."rewash_penalty_mode" = 'rate_threshold'
                   THEN 'per_return' ELSE s."rewash_penalty_mode"::text END
             )::"rewash_rule_versions_mode_enum",
             s."rewash_penalty_fixed", s."rewash_free_quota",
             COALESCE(s."rewash_split_internal_washer_percent", 100),
             COALESCE(s."rewash_split_client_washer_percent", 60)
        FROM "payroll_settings" s
       WHERE NOT EXISTS (
         SELECT 1 FROM "rewash_rule_versions" v WHERE v."company_id" = s."company_id"
       )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "rewash_rule_versions"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "rewash_rule_versions_mode_enum"`);
  }
}
