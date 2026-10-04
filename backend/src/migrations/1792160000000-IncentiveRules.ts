import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Rag'bat qoidalari (1-bosqich: yuvuvchilar, jamoa, kunlik m²).
 *
 * - `incentive_rules` — qoidaning o'zgarmas qismi;
 * - `incentive_rule_versions` — pog'onalar/minimum/holat, SANADAN amal
 *   qiladi (to'xtatish ham versiya);
 * - `incentive_days` — qoidaning bir kunlik natijasi (bir marta);
 * - `incentive_awards` — o'sha kun natijasida har bir xodim;
 * - `order_item_work_logs.bonus_unit_rate` — rag'bat ishga yoziladi va
 *   buyurtma yopilganda tarif bilan birga tushadi.
 */
export class IncentiveRules1792160000000 implements MigrationInterface {
  name = 'IncentiveRules1792160000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const enums: [string, string[]][] = [
      ['incentive_rules_metric_enum', ['washed_area']],
      ['incentive_rules_scope_enum', ['team', 'individual']],
      ['incentive_rules_period_enum', ['day']],
      ['incentive_rules_reward_kind_enum', ['per_unit']],
      ['incentive_days_status_enum', ['evaluated', 'skipped']],
      ['incentive_awards_status_enum', ['active', 'cancelled']],
    ];
    for (const [name, values] of enums) {
      await queryRunner.query(`
        DO $$ BEGIN
          CREATE TYPE "${name}" AS ENUM (${values.map((v) => `'${v}'`).join(', ')});
        EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      `);
    }

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "incentive_rules" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "name" varchar(120) NOT NULL,
        "roles" jsonb NOT NULL DEFAULT '["washer"]',
        "metric" "incentive_rules_metric_enum" NOT NULL,
        "scope" "incentive_rules_scope_enum" NOT NULL,
        "period" "incentive_rules_period_enum" NOT NULL,
        "reward_kind" "incentive_rules_reward_kind_enum" NOT NULL,
        "archived_at" TIMESTAMP WITH TIME ZONE,
        "created_by_id" uuid,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_incentive_rules" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_incentive_rules_company_archived" ON "incentive_rules" ("company_id", "archived_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "incentive_rule_versions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "rule_id" uuid NOT NULL,
        "effective_from" date NOT NULL,
        "active" boolean NOT NULL DEFAULT true,
        "tiers" jsonb NOT NULL,
        "min_share_percent" int NOT NULL DEFAULT 60,
        "created_by_id" uuid,
        "cancelled_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_incentive_rule_versions" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_incentive_rule_versions_rule" ON "incentive_rule_versions" ("company_id", "rule_id", "effective_from")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "incentive_days" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "rule_id" uuid NOT NULL,
        "version_id" uuid,
        "day_key" date NOT NULL,
        "status" "incentive_days_status_enum" NOT NULL,
        "team_total" numeric(14,2) NOT NULL DEFAULT 0,
        "contributors" int NOT NULL DEFAULT 0,
        "average" numeric(14,2) NOT NULL DEFAULT 0,
        "minimum" numeric(14,2) NOT NULL DEFAULT 0,
        "tier_threshold" numeric(14,2),
        "reward_rate" numeric(14,2),
        "min_share_percent" int NOT NULL DEFAULT 0,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_incentive_days" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_incentive_days_rule_day" ON "incentive_days" ("company_id", "rule_id", "day_key")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "incentive_awards" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "day_id" uuid NOT NULL,
        "rule_id" uuid NOT NULL,
        "day_key" date NOT NULL,
        "worker_id" uuid NOT NULL,
        "measure" numeric(14,2) NOT NULL DEFAULT 0,
        "qualified" boolean NOT NULL DEFAULT false,
        "reward_rate" numeric(14,2) NOT NULL DEFAULT 0,
        "amount" numeric(14,2) NOT NULL DEFAULT 0,
        "status" "incentive_awards_status_enum" NOT NULL DEFAULT 'active',
        "cancelled_at" TIMESTAMP WITH TIME ZONE,
        "cancelled_by_id" uuid,
        "cancel_reason" text,
        "revoke_adjustment_id" uuid,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_incentive_awards" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_incentive_awards_day_worker" ON "incentive_awards" ("company_id", "day_id", "worker_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_incentive_awards_worker" ON "incentive_awards" ("company_id", "worker_id")`,
    );

    await queryRunner.query(
      `ALTER TABLE "order_item_work_logs" ADD COLUMN IF NOT EXISTS "bonus_unit_rate" numeric(14,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_work_logs" ADD COLUMN IF NOT EXISTS "incentive_award_id" uuid`,
    );

    // Bekor qilingan rag'batning teskari yozuvi — tizim jarima turi.
    for (const type of [
      'staff_penalty_type_enum',
      'staff_liabilities_penalty_type_enum',
      'payroll_adjustments_penalty_type_enum',
    ]) {
      await queryRunner.query(`
        DO $$ BEGIN
          IF EXISTS (SELECT 1 FROM pg_type WHERE typname = '${type}') THEN
            ALTER TYPE "public"."${type}" ADD VALUE IF NOT EXISTS 'incentive_revoked';
          END IF;
        END $$
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_item_work_logs" DROP COLUMN IF EXISTS "incentive_award_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_work_logs" DROP COLUMN IF EXISTS "bonus_unit_rate"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "incentive_awards"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "incentive_days"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "incentive_rule_versions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "incentive_rules"`);
    for (const name of [
      'incentive_awards_status_enum',
      'incentive_days_status_enum',
      'incentive_rules_reward_kind_enum',
      'incentive_rules_period_enum',
      'incentive_rules_scope_enum',
      'incentive_rules_metric_enum',
    ]) {
      await queryRunner.query(`DROP TYPE IF EXISTS "${name}"`);
    }
    // Enum qiymati (`incentive_revoked`) ATAYLAB olib tashlanmaydi —
    // Postgres'da bu mavjud qatorlarni o'qilmas qiladi.
  }
}
