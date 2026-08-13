import { MigrationInterface, QueryRunner } from 'typeorm';

export class AiAssistantLogs1786100000000 implements MigrationInterface {
  name = 'AiAssistantLogs1786100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_assistant_logs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid,
        "user_id" uuid,
        "user_role" character varying(50),
        "page_path" character varying(200),
        "locale" character varying(20),
        "message" character varying(500) NOT NULL,
        "success" boolean NOT NULL DEFAULT true,
        "model" character varying(80),
        "latency_ms" integer,
        "sources" text,
        "error_message" character varying(500),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ai_assistant_logs" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ai_assistant_logs_created"
      ON "ai_assistant_logs" ("created_at")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ai_assistant_logs_company_created"
      ON "ai_assistant_logs" ("company_id", "created_at")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ai_assistant_logs_page_created"
      ON "ai_assistant_logs" ("page_path", "created_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_assistant_logs_page_created"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_assistant_logs_company_created"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ai_assistant_logs_created"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_assistant_logs"`);
  }
}
