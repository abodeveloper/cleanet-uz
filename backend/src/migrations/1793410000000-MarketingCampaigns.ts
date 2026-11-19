import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Reklama kuzatuvi (2026-11-19, rahbar bilan kelishilgan): bot havolasi
 * (`t.me/<bot>?start=c_<code>`) va reklama raqami bo'yicha murojaat va
 * odam qaysi reklamadan kelgani; reklamaga sarflangan pul.
 */
export class MarketingCampaigns1793410000000 implements MigrationInterface {
  name = 'MarketingCampaigns1793410000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "marketing_campaigns" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "name" character varying(120) NOT NULL,
        "channel" character varying(16) NOT NULL DEFAULT 'instagram',
        "code" character varying(24) NOT NULL,
        "phone_number" character varying(20),
        "created_by_id" uuid,
        "archived_at" timestamptz,
        CONSTRAINT "PK_marketing_campaigns" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_marketing_campaigns_company_code" ON "marketing_campaigns" ("company_id", "code")`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "marketing_spends" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "campaign_id" uuid NOT NULL,
        "spent_on" date NOT NULL,
        "amount" numeric(14,2) NOT NULL,
        "note" character varying(255),
        "created_by_id" uuid,
        CONSTRAINT "PK_marketing_spends" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_marketing_spends_campaign_day" ON "marketing_spends" ("company_id", "campaign_id", "spent_on")`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "marketing_visits" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "campaign_id" uuid NOT NULL,
        "chat_id" character varying(64) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "last_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_marketing_visits" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_marketing_visits_campaign_chat" ON "marketing_visits" ("campaign_id", "chat_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_marketing_visits_chat_last" ON "marketing_visits" ("company_id", "chat_id", "last_at")`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "campaign_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "campaign_id" uuid`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customers" DROP COLUMN IF EXISTS "campaign_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "campaign_id"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "marketing_visits"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "marketing_spends"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "marketing_campaigns"`);
  }
}
