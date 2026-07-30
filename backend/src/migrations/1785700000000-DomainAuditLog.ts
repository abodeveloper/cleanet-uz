import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Domain audit jurnali: korxona/xizmat/payroll/compensation/mijoz o‘zgarishlari.
 */
export class DomainAuditLog1785700000000 implements MigrationInterface {
  name = 'DomainAuditLog1785700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."domain_audit_entity_type_enum" AS ENUM (
          'company', 'service', 'payroll_settings', 'compensation_plan', 'customer'
        );
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."domain_audit_action_enum" AS ENUM (
          'create', 'update', 'delete'
        );
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "domain_audit_logs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "entity_type" "public"."domain_audit_entity_type_enum" NOT NULL,
        "entity_id" uuid NOT NULL,
        "action" "public"."domain_audit_action_enum" NOT NULL,
        "actor_id" uuid,
        "actor_role" character varying(50),
        "note" text,
        "snapshot" jsonb,
        CONSTRAINT "PK_domain_audit_logs" PRIMARY KEY ("id"),
        CONSTRAINT "FK_domain_audit_actor"
          FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_domain_audit_entity"
        ON "domain_audit_logs" ("company_id", "entity_type", "entity_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_domain_audit_created"
        ON "domain_audit_logs" ("company_id", "created_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "domain_audit_logs"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."domain_audit_action_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."domain_audit_entity_type_enum"`,
    );
  }
}
