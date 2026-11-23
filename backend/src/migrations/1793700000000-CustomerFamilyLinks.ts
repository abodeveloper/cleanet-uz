import { MigrationInterface, QueryRunner } from 'typeorm';

/** «Oila a'zosi» — mijoz kartasini boshqa raqam egasi Kabinetdan kuzatadi. */
export class CustomerFamilyLinks1793700000000 implements MigrationInterface {
  name = 'CustomerFamilyLinks1793700000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS "customer_family_links" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "customer_id" uuid NOT NULL,
        "member_phone" varchar(20) NOT NULL,
        "note" varchar(60),
        "muted" boolean NOT NULL DEFAULT false,
        "added_by_kind" varchar(12) NOT NULL DEFAULT 'staff',
        "added_by_id" uuid,
        "removed_at" timestamptz,
        "removed_by_kind" varchar(12),
        CONSTRAINT "PK_customer_family_links" PRIMARY KEY ("id"),
        CONSTRAINT "FK_customer_family_links_customer" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_customer_family_links_added_by" FOREIGN KEY ("added_by_id") REFERENCES "users"("id") ON DELETE SET NULL
      )`);
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_customer_family_links_active" ON "customer_family_links" ("company_id", "customer_id", "member_phone") WHERE "removed_at" IS NULL`,
    );
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_customer_family_links_member" ON "customer_family_links" ("company_id", "member_phone")`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "customer_family_links"`);
  }
}
