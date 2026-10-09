import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xodim birinchi marta qachon kirgani. Ilgari birinchi kirish ham «Yangi
 * qurilmadan kirish» ogohlantirishi bo'lib borardi, xodimlar ro'yxatida esa
 * «hali kirmagan» bilan «uzoq vaqt kirmagan» farqlanmasdi.
 *
 * Mavjud xodimlar ma'lum izlardan to'ldiriladi (kirish jurnali, qurilma
 * sessiyalari, oxirgi faollik) — eng ertasi. Hech qaysi iz bo'lmasa `NULL`
 * qoladi: ya'ni haqiqatan kirmagan.
 */
export class UserFirstLogin1792560000000 implements MigrationInterface {
  name = 'UserFirstLogin1792560000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS first_login_at timestamptz NULL`,
    );
    await queryRunner.query(`
      UPDATE users u
         SET first_login_at = LEAST(
               (SELECT MIN(a.created_at) FROM security_audit_logs a
                 WHERE a.actor_id = u.id AND a.event = 'login_success' AND a.success),
               (SELECT MIN(s.created_at) FROM user_sessions s WHERE s.user_id = u.id),
               u.last_seen_at
             )
       WHERE u.first_login_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users DROP COLUMN IF EXISTS first_login_at`);
  }
}
