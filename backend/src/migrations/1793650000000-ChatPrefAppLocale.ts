import { MigrationInterface, QueryRunner } from 'typeorm';

/** Kabinet tili (kirill, inglizcha ham) — bot tilidan alohida ustun. */
export class ChatPrefAppLocale1793650000000 implements MigrationInterface {
  name = 'ChatPrefAppLocale1793650000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "telegram_chat_prefs" ADD COLUMN IF NOT EXISTS "app_locale" varchar(10)`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "telegram_chat_prefs" DROP COLUMN IF EXISTS "app_locale"`,
    );
  }
}
