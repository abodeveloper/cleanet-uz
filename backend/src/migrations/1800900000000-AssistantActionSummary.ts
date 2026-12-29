import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tasdiqlangan HAR AI kartasi nima qilgani bir gapda («№ 15 ga Sardor
 * biriktirildi»): AI buni suhbatdan qidirmay, bazadan biladi (egasi,
 * 2026-12-30). Eski qatorlarda `NULL` — ular turi bo'yicha aytiladi.
 */
export class AssistantActionSummary1800900000000 implements MigrationInterface {
  name = 'AssistantActionSummary1800900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "assistant_action_uses" ADD COLUMN IF NOT EXISTS "summary" varchar(400)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_assistant_action_uses_recent" ON "assistant_action_uses" ("company_id", "user_id", "created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_assistant_action_uses_recent"`,
    );
    await queryRunner.query(
      `ALTER TABLE "assistant_action_uses" DROP COLUMN IF EXISTS "summary"`,
    );
  }
}
