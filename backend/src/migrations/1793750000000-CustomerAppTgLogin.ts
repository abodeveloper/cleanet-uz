import { MigrationInterface, QueryRunner } from 'typeorm';

/** Brauzerdagi Kabinetga Telegram orqali kirish chiptalari. */
export class CustomerAppTgLogin1793750000000 implements MigrationInterface {
  name = 'CustomerAppTgLogin1793750000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS "customer_app_tg_logins" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "company_id" uuid NOT NULL,
        "nonce_hash" varchar(64) NOT NULL,
        "status" varchar(8) NOT NULL DEFAULT 'pending',
        "chat_id" varchar(32),
        "customer_id" uuid,
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        CONSTRAINT "PK_customer_app_tg_logins" PRIMARY KEY ("id")
      )
    `);
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_customer_app_tg_logins_nonce" ON "customer_app_tg_logins" ("nonce_hash")`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "customer_app_tg_logins"`);
  }
}
