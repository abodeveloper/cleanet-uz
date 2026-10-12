import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Davomat: xodim ishga kelgani va ketganini yuz orqali belgilaydi — o'z
 * telefonida (yuz + joy) yoki korxonadagi qurilmada (yuz).
 *
 * Modul default O'CHIQ (`attendance_enabled = false`) — mavjud korxonalarda
 * hech narsa o'zgarmaydi. Holat/manba ustunlari `varchar`: Postgres enum'i
 * emas, yangi qiymat (masalan tashqi apparat) migratsiyasiz qo'shiladi.
 */
export class Attendance1792620000000 implements MigrationInterface {
  name = 'Attendance1792620000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "attendance_enabled" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "attendance_enabled_at" timestamptz NULL,
        ADD COLUMN IF NOT EXISTS "attendance_rules" jsonb NOT NULL DEFAULT '{}'::jsonb
    `);
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "attendance_schedule" jsonb NULL`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "attendance_records" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL REFERENCES "companies"("id") ON DELETE CASCADE,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        "user_id" uuid NOT NULL,
        "work_date" date NOT NULL,
        "check_in_at" timestamptz NULL,
        "check_out_at" timestamptz NULL,
        "check_in_source" varchar(12) NULL,
        "check_out_source" varchar(12) NULL,
        "check_in_meta" jsonb NULL,
        "check_out_meta" jsonb NULL,
        "scheduled_start" smallint NULL,
        "scheduled_end" smallint NULL,
        "grace_minutes" smallint NOT NULL DEFAULT 0,
        "late_minutes" integer NOT NULL DEFAULT 0,
        "early_leave_minutes" integer NOT NULL DEFAULT 0,
        "review_status" varchar(12) NOT NULL DEFAULT 'none',
        "review_reasons" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "reviewed_by_id" uuid NULL,
        "reviewed_at" timestamptz NULL,
        "absence_kind" varchar(16) NULL,
        "note" text NULL,
        "edited_by_id" uuid NULL,
        "edited_at" timestamptz NULL,
        CONSTRAINT "PK_attendance_records" PRIMARY KEY ("id"),
        CONSTRAINT "FK_attendance_records_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_attendance_user_date" ON "attendance_records" ("user_id", "work_date")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_attendance_company_date" ON "attendance_records" ("company_id", "work_date")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "attendance_challenges" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" timestamp NOT NULL DEFAULT now(),
        "company_id" uuid NOT NULL REFERENCES "companies"("id") ON DELETE CASCADE,
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "kind" varchar(12) NOT NULL,
        "action" varchar(20) NULL,
        "kiosk_id" uuid NULL,
        "similarity" real NULL,
        "expires_at" timestamptz NOT NULL,
        "attempts" integer NOT NULL DEFAULT 0,
        "consumed_at" timestamptz NULL,
        CONSTRAINT "PK_attendance_challenges" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_attendance_challenges_user" ON "attendance_challenges" ("user_id", "created_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "attendance_kiosks" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL REFERENCES "companies"("id") ON DELETE CASCADE,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        "name" varchar(80) NOT NULL,
        "token_hash" varchar(64) NOT NULL,
        "created_by_id" uuid NULL,
        "last_seen_at" timestamptz NULL,
        "revoked_at" timestamptz NULL,
        CONSTRAINT "PK_attendance_kiosks" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_attendance_kiosks_token" UNIQUE ("token_hash")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_attendance_kiosks_company" ON "attendance_kiosks" ("company_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "attendance_kiosks"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "attendance_challenges"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "attendance_records"`);
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "attendance_schedule"`,
    );
    await queryRunner.query(`
      ALTER TABLE "companies"
        DROP COLUMN IF EXISTS "attendance_rules",
        DROP COLUMN IF EXISTS "attendance_enabled_at",
        DROP COLUMN IF EXISTS "attendance_enabled"
    `);
  }
}
