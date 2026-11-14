import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Mijoz botidagi AI savol-javoblari (xotira, chegara sanog'i, iz). */
export class CustomerBotAiMessages1793290000000 implements MigrationInterface {
  name = 'CustomerBotAiMessages1793290000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "customer_bot_ai_messages" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "chat_id" varchar(64) NOT NULL,
        "customer_id" uuid,
        "question" text NOT NULL,
        "answer" text,
        "intent" varchar(16),
        "outcome" varchar(16) NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_customer_bot_ai_messages" PRIMARY KEY ("id"),
        CONSTRAINT "FK_customer_bot_ai_messages_company" FOREIGN KEY ("company_id")
          REFERENCES "companies"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_customer_bot_ai_messages_chat" ON "customer_bot_ai_messages" ("company_id", "chat_id", "created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "customer_bot_ai_messages"`);
  }
}
