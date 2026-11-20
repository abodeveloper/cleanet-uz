import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Murojaatga eslatma (vazifa) — `assistant_reminders.request_id` (2026-11-20). */
export class RequestReminders1793520000000 implements MigrationInterface {
  name = 'RequestReminders1793520000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "assistant_reminders" ADD COLUMN IF NOT EXISTS "request_id" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_assistant_reminders_request" ON "assistant_reminders" ("request_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_assistant_reminders_request"`);
    await queryRunner.query(`ALTER TABLE "assistant_reminders" DROP COLUMN IF EXISTS "request_id"`);
  }
}
