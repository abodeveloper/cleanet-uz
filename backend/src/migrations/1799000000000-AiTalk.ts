import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * AI bilan ovozli suhbat: korxonaga kunlik daqiqa (0 — o'chiq, standart) va
 * suhbatlar jadvali. Standart 0 ataylab: suhbat daqiqasiga pul turadi, uni
 * super admin korxonama-korxona yoqadi.
 */
export class AiTalk1799000000000 implements MigrationInterface {
  name = 'AiTalk1799000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "ai_talk_minutes" integer NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_talk_sessions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "day" date NOT NULL,
        "key_source" character varying(16) NOT NULL,
        "interaction_id" character varying(255) NOT NULL,
        "seconds" integer NOT NULL DEFAULT 0,
        "input_tokens" bigint NOT NULL DEFAULT 0,
        "output_tokens" bigint NOT NULL DEFAULT 0,
        "cost_usd" numeric(12,6) NOT NULL DEFAULT 0,
        "started_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "last_seen_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "ended_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_ai_talk_sessions" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ai_talk_sessions_user_day" ON "ai_talk_sessions" ("company_id", "user_id", "day")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ai_talk_sessions_open" ON "ai_talk_sessions" ("last_seen_at") WHERE "ended_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_talk_sessions"`);
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "ai_talk_minutes"`,
    );
  }
}
