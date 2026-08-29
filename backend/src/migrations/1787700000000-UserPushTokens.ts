import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mobil ilova push tokenlari va `push` bildirishnoma kanali.
 *
 * Kanal ustuni yo'q — sozlamalar `company_notification_settings.preferences`
 * (JSONB) da saqlanadi, shuning uchun faqat jadval kerak.
 */
export class UserPushTokens1787700000000 implements MigrationInterface {
  name = 'UserPushTokens1787700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "user_push_tokens" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "token" character varying(200) NOT NULL,
        "platform" character varying(20),
        "last_seen_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_user_push_tokens" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_user_push_tokens_token" UNIQUE ("token"),
        CONSTRAINT "FK_user_push_tokens_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_user_push_tokens_company_user"
      ON "user_push_tokens" ("company_id", "user_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "user_push_tokens"`);
  }
}
