import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Moliyaviy audit jurnali (append-only): chiqim/xodim to'lovi/bonus-jarima/to'lov
 * yozuvlarining tahrir/o'chirish/tasdiqlash/refund izlari.
 */
export class FinancialAuditLog1784711000000 implements MigrationInterface {
  name = 'FinancialAuditLog1784711000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."financial_audit_entity_type_enum" AS ENUM (
          'expense', 'employee_payment', 'payroll_adjustment', 'payment'
        );
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."financial_audit_action_enum" AS ENUM (
          'create', 'update', 'delete', 'approve', 'reject', 'refund'
        );
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "financial_audit_logs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "entity_type" "public"."financial_audit_entity_type_enum" NOT NULL,
        "entity_id" uuid NOT NULL,
        "action" "public"."financial_audit_action_enum" NOT NULL,
        "actor_id" uuid,
        "actor_role" character varying(50),
        "note" text,
        "snapshot" jsonb,
        CONSTRAINT "PK_financial_audit_logs" PRIMARY KEY ("id"),
        CONSTRAINT "FK_financial_audit_actor"
          FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_fin_audit_entity"
        ON "financial_audit_logs" ("company_id", "entity_type", "entity_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_fin_audit_created"
        ON "financial_audit_logs" ("company_id", "created_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "financial_audit_logs"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."financial_audit_action_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."financial_audit_entity_type_enum"`,
    );
  }
}
