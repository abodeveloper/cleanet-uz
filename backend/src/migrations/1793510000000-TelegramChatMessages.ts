import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Botdagi mijoz bilan yozishma — operator Cleanet'dan javob yozadi (2026-11-20). */
export class TelegramChatMessages1793510000000 implements MigrationInterface {
  name = 'TelegramChatMessages1793510000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "telegram_chat_messages" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "chat_id" varchar(64) NOT NULL,
        "direction" varchar(8) NOT NULL,
        "text" text NOT NULL,
        "sent_at" timestamptz NOT NULL,
        "request_id" uuid,
        "sent_by_id" uuid,
        "by_ai" boolean NOT NULL DEFAULT false,
        CONSTRAINT "PK_telegram_chat_messages" PRIMARY KEY ("id")
      )`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_telegram_chat_messages_chat" ON "telegram_chat_messages" ("company_id", "chat_id", "sent_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_telegram_chat_messages_request" ON "telegram_chat_messages" ("request_id", "sent_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "telegram_chat_messages"`);
  }
}
