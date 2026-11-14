import type { MigrationInterface, QueryRunner } from 'typeorm';

/** AI yordamchi suhbatlari — serverda, hamma qurilmada bir xil. */
export class AssistantThreads1793340000000 implements MigrationInterface {
  name = 'AssistantThreads1793340000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "assistant_threads" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "title" varchar(120),
        "first_question" varchar(200) NOT NULL DEFAULT '',
        "messages" jsonb NOT NULL DEFAULT '[]',
        "message_count" integer NOT NULL DEFAULT 0,
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_assistant_threads" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_assistant_threads_user" ON "assistant_threads" ("user_id", "updated_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "assistant_threads"`);
  }
}
