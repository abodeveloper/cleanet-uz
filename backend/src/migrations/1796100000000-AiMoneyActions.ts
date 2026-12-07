import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * AI orqali pul amallari (owner 2026-12-07): korxona o'chirgichi
 * (`companies.ai_money_actions`, standart O'CHIQ — rahbar o'zi yoqadi) va
 * tasdiq kartasining bir martalik belgisi (`assistant_action_uses`) — bitta
 * karta ikki marta bosilsa ikki chiqim yozilmasin.
 */
export class AiMoneyActions1796100000000 implements MigrationInterface {
  name = 'AiMoneyActions1796100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "ai_money_actions" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "assistant_action_uses" (
         "id" uuid NOT NULL,
         "company_id" uuid NOT NULL,
         "user_id" uuid NOT NULL,
         "type" varchar(30) NOT NULL,
         "ref_id" varchar(80),
         "created_at" timestamptz NOT NULL DEFAULT now(),
         CONSTRAINT "PK_assistant_action_uses" PRIMARY KEY ("id")
       )`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_assistant_action_uses_ref" ON "assistant_action_uses" ("company_id", "ref_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "assistant_action_uses"`);
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "ai_money_actions"`,
    );
  }
}
