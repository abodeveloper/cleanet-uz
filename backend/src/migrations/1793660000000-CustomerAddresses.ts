import { MigrationInterface, QueryRunner } from 'typeorm';

/** Kabinetdagi «Manzillarim» — mijozning nomlangan manzillari (xaritadagi nuqta bilan). */
export class CustomerAddresses1793660000000 implements MigrationInterface {
  name = 'CustomerAddresses1793660000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS "customer_addresses" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "customer_id" uuid NOT NULL,
        "label" varchar(8) NOT NULL,
        "name" varchar(40),
        "address" varchar(300) NOT NULL,
        "lat" numeric(10,7) NOT NULL,
        "lng" numeric(10,7) NOT NULL,
        "entrance" varchar(10),
        "floor" varchar(10),
        "apartment" varchar(10),
        "landmark" varchar(150),
        "has_lift" boolean,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_customer_addresses" PRIMARY KEY ("id"),
        CONSTRAINT "FK_customer_addresses_customer" FOREIGN KEY ("customer_id")
          REFERENCES "customers"("id") ON DELETE CASCADE
      )`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_customer_addresses_customer" ON "customer_addresses" ("company_id", "customer_id")`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "customer_addresses"`);
  }
}
