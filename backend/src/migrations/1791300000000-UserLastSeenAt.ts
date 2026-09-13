import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xodim faolligi — oxirgi marta tizimda bo‘lgan vaqt.
 * Real vaqt «onlayn» esa SSE ulanishidan (xotirada) o‘qiladi.
 */
export class UserLastSeenAt1791300000000 implements MigrationInterface {
  name = 'UserLastSeenAt1791300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "last_seen_at" TIMESTAMPTZ NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users" DROP COLUMN IF EXISTS "last_seen_at"
    `);
  }
}
