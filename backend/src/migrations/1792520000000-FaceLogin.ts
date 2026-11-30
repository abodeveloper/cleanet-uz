import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yuz orqali kirish (docs/agents/auth.md → «Yuz orqali kirish»).
 *
 * - `companies.face_login_required` — default `false`: bugungi xatti-harakat,
 *   hech bir korxonada hech narsa o'zgarmaydi.
 * - `user_face_profiles` — faqat yuz IZI (128 son), rasm saqlanmaydi.
 * - `auth_face_challenges` — bir martalik kirish sinovi.
 */
export class FaceLogin1792520000000 implements MigrationInterface {
  name = 'FaceLogin1792520000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE companies ADD COLUMN IF NOT EXISTS face_login_required boolean NOT NULL DEFAULT false`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS user_face_profiles (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        company_id uuid NOT NULL,
        created_at timestamp NOT NULL DEFAULT now(),
        updated_at timestamp NOT NULL DEFAULT now(),
        user_id uuid NOT NULL,
        embedding real[] NOT NULL,
        model_version varchar(40) NOT NULL,
        consent_at timestamptz NOT NULL,
        enrolled_by_id uuid NULL,
        CONSTRAINT "UQ_user_face_profiles_user" UNIQUE (user_id),
        CONSTRAINT "FK_user_face_profiles_user" FOREIGN KEY (user_id)
          REFERENCES users(id) ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_user_face_profiles_company" ON user_face_profiles (company_id)`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS auth_face_challenges (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        created_at timestamp NOT NULL DEFAULT now(),
        user_id uuid NOT NULL,
        company_id uuid NULL,
        action varchar(20) NOT NULL,
        expires_at timestamptz NOT NULL,
        attempts int NOT NULL DEFAULT 0,
        consumed_at timestamptz NULL
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_auth_face_challenges_user" ON auth_face_challenges (user_id, created_at)`,
    );

    // Postgres enum — `down()` da O'CHIRILMAYDI (docs/agents/notifications/activity-log-and-outbox.md, enum qoidasi).
    await queryRunner.query(
      `ALTER TYPE security_audit_event_enum ADD VALUE IF NOT EXISTS 'face_enrolled'`,
    );
    await queryRunner.query(
      `ALTER TYPE security_audit_event_enum ADD VALUE IF NOT EXISTS 'face_removed'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS auth_face_challenges`);
    await queryRunner.query(`DROP TABLE IF EXISTS user_face_profiles`);
    await queryRunner.query(
      `ALTER TABLE companies DROP COLUMN IF EXISTS face_login_required`,
    );
  }
}
