import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Pul joylari va ular orasidagi o'tkazma.
 *
 * Ilgari daftardagi «Naqd» korxona bo'yicha BITTA edi: ikki kassir yoki
 * kassir bilan rahbar bo'lsa «qaysi pul kimda?» degan savolga javob yo'q
 * edi, kassirdan rahbarga topshirish esa «Inkassatsiya» bo'lib BANKka
 * yozilardi. Endi har naqd qatori qaysi kassada ekani bilan yoziladi
 * (`ledger_entries.place_id`), o'tkazma esa ikki tomonlama tasdiqlanadi.
 *
 * Eski naqd qatorlari tegilmaydi (`place_id` null = «Asosiy kassa»);
 * daftarni qayta qurish ularni bajargan odamning kassasiga taqsimlaydi.
 * `down()` enum qiymatlarini O'CHIRMAYDI.
 */
export class MoneyPlaces1792330000000 implements MigrationInterface {
  name = 'MoneyPlaces1792330000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_entry_type_enum" ADD VALUE IF NOT EXISTS 'transfer'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_ref_type_enum" ADD VALUE IF NOT EXISTS 'money_transfer'`,
    );

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."money_place_kind_enum" AS ENUM ('cash_drawer', 'owner_cash', 'bank');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."money_transfer_status_enum" AS ENUM ('pending', 'confirmed', 'rejected', 'cancelled');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "money_places" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "kind" "public"."money_place_kind_enum" NOT NULL,
        "user_id" uuid,
        "archived_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_money_places" PRIMARY KEY ("id"),
        CONSTRAINT "FK_money_places_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE SET NULL
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_money_places_company_kind" ON "money_places" ("company_id", "kind")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_money_places_user" ON "money_places" ("company_id", "user_id") WHERE "user_id" IS NOT NULL`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "money_transfers" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "from_place_id" uuid NOT NULL,
        "to_place_id" uuid NOT NULL,
        "amount" numeric(14,2) NOT NULL,
        "status" "public"."money_transfer_status_enum" NOT NULL DEFAULT 'pending',
        "note" text,
        "created_by_id" uuid,
        "resolved_by_id" uuid,
        "resolved_at" TIMESTAMP WITH TIME ZONE,
        "resolve_note" text,
        CONSTRAINT "PK_money_transfers" PRIMARY KEY ("id"),
        CONSTRAINT "FK_money_transfers_from" FOREIGN KEY ("from_place_id")
          REFERENCES "money_places"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_money_transfers_to" FOREIGN KEY ("to_place_id")
          REFERENCES "money_places"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_money_transfers_created_by" FOREIGN KEY ("created_by_id")
          REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_money_transfers_resolved_by" FOREIGN KEY ("resolved_by_id")
          REFERENCES "users"("id") ON DELETE SET NULL
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_money_transfers_company_status" ON "money_transfers" ("company_id", "status", "created_at")`,
    );

    await queryRunner.query(
      `ALTER TABLE "ledger_entries" ADD COLUMN IF NOT EXISTS "place_id" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ledger_entries_company_account_place" ON "ledger_entries" ("company_id", "account", "place_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_ledger_entries_company_account_place"`);
    await queryRunner.query(`ALTER TABLE "ledger_entries" DROP COLUMN IF EXISTS "place_id"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "money_transfers"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "money_places"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."money_transfer_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."money_place_kind_enum"`);
  }
}
