import { MigrationInterface, QueryRunner } from 'typeorm';

export class AiAssistantLogAnswer1786200000000 implements MigrationInterface {
  name = 'AiAssistantLogAnswer1786200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ai_assistant_logs" ADD COLUMN IF NOT EXISTS "answer" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "ai_assistant_logs" ADD COLUMN IF NOT EXISTS "retrieval_mode" character varying(20)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ai_assistant_logs" DROP COLUMN IF EXISTS "retrieval_mode"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ai_assistant_logs" DROP COLUMN IF EXISTS "answer"`,
    );
  }
}
