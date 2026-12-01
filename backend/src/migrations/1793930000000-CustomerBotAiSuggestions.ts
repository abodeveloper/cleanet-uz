import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * AI o'rganish takliflari — rahbar tasdiqlaydigan savol-javob qoralamalari
 * (`customer_bot_ai_suggestions`, `CustomerBotAiLearningService`).
 */
export class CustomerBotAiSuggestions1793930000000 implements MigrationInterface {
  name = 'CustomerBotAiSuggestions1793930000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "customer_bot_ai_suggestions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "question" text NOT NULL,
        "answer" text NOT NULL DEFAULT '',
        "examples" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "hits" integer NOT NULL DEFAULT 1,
        "status" varchar(16) NOT NULL DEFAULT 'pending',
        "decided_at" timestamptz,
        "decided_by_id" uuid,
        CONSTRAINT "PK_customer_bot_ai_suggestions" PRIMARY KEY ("id")
      )`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_customer_bot_ai_suggestions_status"
         ON "customer_bot_ai_suggestions" ("company_id", "status")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS "customer_bot_ai_suggestions"`,
    );
  }
}
