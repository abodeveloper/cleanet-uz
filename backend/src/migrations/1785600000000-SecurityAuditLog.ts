import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xavfsizlik auditi jurnali: login, parol, xodim boshqaruvi (IP/UA bilan).
 */
export class SecurityAuditLog1785600000000 implements MigrationInterface {
  name = 'SecurityAuditLog1785600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."security_audit_event_enum" AS ENUM (
          'login_success',
          'login_failure',
          'password_change',
          'password_reset_request',
          'password_reset_success',
          'password_reset_failure',
          'user_created',
          'user_updated',
          'user_deleted',
          'user_password_reset'
        );
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "security_audit_logs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "event" "public"."security_audit_event_enum" NOT NULL,
        "success" boolean NOT NULL DEFAULT true,
        "actor_id" uuid,
        "actor_role" character varying(50),
        "phone_attempt" character varying(20),
        "target_user_id" uuid,
        "ip_address" character varying(64),
        "user_agent" character varying(512),
        "metadata" jsonb,
        CONSTRAINT "PK_security_audit_logs" PRIMARY KEY ("id"),
        CONSTRAINT "FK_security_audit_actor"
          FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_security_audit_target"
          FOREIGN KEY ("target_user_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_sec_audit_company_created"
        ON "security_audit_logs" ("company_id", "created_at")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_sec_audit_company_event"
        ON "security_audit_logs" ("company_id", "event")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "security_audit_logs"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."security_audit_event_enum"`,
    );
  }
}
