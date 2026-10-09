import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yuz xavfsizlik sababi bilan rad etilgan kirish urinishlari — HODISA va
 * uning urinishlari (kadrlar bilan). Ilgari kirish kadrlari umuman
 * saqlanmasdi va rahbar kim urinib ko'rganini bilmasdi. 90 kundan keyin
 * o'chiriladi; «xodimning o'zi» bo'lib yopilganda kadrlar darhol o'chadi.
 */
export class FaceLoginAttempts1792550000000 implements MigrationInterface {
  name = 'FaceLoginAttempts1792550000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS face_attempt_incidents (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status varchar(20) NOT NULL DEFAULT 'open',
        resolution varchar(30) NULL,
        reason varchar(30) NOT NULL,
        risk_level varchar(10) NOT NULL DEFAULT 'normal',
        risk_reasons jsonb NOT NULL DEFAULT '[]',
        attempt_count int NOT NULL DEFAULT 0,
        first_at timestamptz NOT NULL,
        last_at timestamptz NOT NULL,
        ip_address varchar(64) NULL,
        user_agent text NULL,
        challenge_expires_at timestamptz NOT NULL,
        notified_at timestamptz NULL,
        resolved_at timestamptz NULL,
        resolved_by_id uuid NULL REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        updated_at TIMESTAMP NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_face_incidents_company"
         ON face_attempt_incidents (company_id, status, last_at)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_face_incidents_user"
         ON face_attempt_incidents (user_id, status, last_at)`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS face_login_attempts (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        incident_id uuid NOT NULL REFERENCES face_attempt_incidents(id) ON DELETE CASCADE,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        challenge_id uuid NULL,
        reason varchar(30) NOT NULL,
        similarity real NULL,
        ip_address varchar(64) NULL,
        user_agent text NULL,
        front_embedding real[] NULL,
        action_embedding real[] NULL,
        front_photo bytea NULL,
        action_photo bytea NULL,
        has_photos boolean NOT NULL DEFAULT false,
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        updated_at TIMESTAMP NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_face_login_attempts_incident"
         ON face_login_attempts (incident_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_face_login_attempts_user"
         ON face_login_attempts (user_id, created_at)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS face_login_attempts`);
    await queryRunner.query(`DROP TABLE IF EXISTS face_attempt_incidents`);
  }
}
