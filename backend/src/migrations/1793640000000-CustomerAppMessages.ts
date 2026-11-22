import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kabinetdagi «Xabarlar» — mijozga botda yuborilgan xabarlarning nusxasi
 * (o'qilgani belgisi bilan). Mijoz o'chirilsa xabarlari ham o'chadi.
 */
export class CustomerAppMessages1793640000000 implements MigrationInterface {
  name = 'CustomerAppMessages1793640000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS "customer_app_messages" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "customer_id" uuid NOT NULL,
        "order_id" uuid,
        "order_number" int,
        "kind" varchar(24) NOT NULL,
        "title" jsonb NOT NULL,
        "facts" jsonb,
        "note" jsonb,
        "dedupe_key" varchar(200),
        "read_at" timestamptz,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_customer_app_messages" PRIMARY KEY ("id"),
        CONSTRAINT "FK_customer_app_messages_customer" FOREIGN KEY ("customer_id")
          REFERENCES "customers"("id") ON DELETE CASCADE
      )`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_customer_app_messages_customer" ON "customer_app_messages" ("company_id", "customer_id", "created_at")`,
    );
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_customer_app_messages_dedupe" ON "customer_app_messages" ("dedupe_key") WHERE "dedupe_key" IS NOT NULL`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "customer_app_messages"`);
  }
}
