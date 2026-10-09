import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kirilgan qurilmalar. Ilgari parol o'zgarganda boshqa qurilma token
 * muddati tugaguncha (7 kun) ishlayverardi — token faqat imzo bo'yicha
 * tekshirilardi. Endi har kirish qator bo'ladi va yopilishi bilan
 * qurilma chiqib ketadi.
 *
 * `legacy_tokens_invalid_before` — shu migratsiyadan OLDIN berilgan
 * (`sid` siz) tokenlarni parol o'zgarganda yopish uchun.
 */
export class UserSessions1792540000000 implements MigrationInterface {
  name = 'UserSessions1792540000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS user_sessions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        platform varchar(20) NOT NULL,
        device_name varchar(120) NULL,
        user_agent text NULL,
        ip_address varchar(64) NULL,
        face boolean NOT NULL DEFAULT false,
        last_seen_at timestamptz NOT NULL,
        last_ip varchar(64) NULL,
        expires_at timestamptz NOT NULL,
        revoked_at timestamptz NULL,
        revoked_reason varchar(30) NULL,
        revoked_by_id uuid NULL,
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        updated_at TIMESTAMP NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_user_sessions_user_revoked"
         ON user_sessions (user_id, revoked_at)`,
    );
    await queryRunner.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS legacy_tokens_invalid_before timestamptz NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE user_push_tokens ADD COLUMN IF NOT EXISTS session_id uuid NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_user_push_tokens_session"
         ON user_push_tokens (session_id)`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."security_audit_event_enum" ADD VALUE IF NOT EXISTS 'session_revoked'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_user_push_tokens_session"`);
    await queryRunner.query(
      `ALTER TABLE user_push_tokens DROP COLUMN IF EXISTS session_id`,
    );
    await queryRunner.query(
      `ALTER TABLE users DROP COLUMN IF EXISTS legacy_tokens_invalid_before`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS user_sessions`);
    // Enum qiymati o'chirilmaydi: mavjud jurnal qatorlari o'qilmay qolardi.
  }
}
