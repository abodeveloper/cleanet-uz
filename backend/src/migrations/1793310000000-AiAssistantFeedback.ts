import type { MigrationInterface, QueryRunner } from 'typeorm';

/** AI javobiga xodim bahosi (👍/👎) — sifatni o'lchash uchun. */
export class AiAssistantFeedback1793310000000 implements MigrationInterface {
  name = 'AiAssistantFeedback1793310000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ai_assistant_logs" ADD COLUMN IF NOT EXISTS "feedback" smallint`,
    );
    await queryRunner.query(
      `ALTER TABLE "ai_assistant_logs" ADD COLUMN IF NOT EXISTS "feedback_note" varchar(300)`,
    );
    await queryRunner.query(
      `ALTER TABLE "ai_assistant_logs" ADD COLUMN IF NOT EXISTS "feedback_at" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const col of ['feedback_at', 'feedback_note', 'feedback']) {
      await queryRunner.query(
        `ALTER TABLE "ai_assistant_logs" DROP COLUMN IF EXISTS "${col}"`,
      );
    }
  }
}
