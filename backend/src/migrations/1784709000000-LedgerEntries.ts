import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Buxgalteriya defteri (general ledger) — ikki tomonlama, append-only.
 * Barcha pul harakati (to'lov, chiqim, ish haqi, xodim to'lovi) shu jadvalga
 * yoziladi va moliyaning yagona manbasiga aylanadi.
 */
export class LedgerEntries1784709000000 implements MigrationInterface {
  name = 'LedgerEntries1784709000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."ledger_account_enum" AS ENUM (
          'cash', 'click', 'terminal', 'revenue',
          'operating_expense', 'salary_expense', 'employee_payable'
        );
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."ledger_entry_type_enum" AS ENUM (
          'payment', 'refund', 'expense', 'salary_accrual',
          'employee_payment', 'adjustment', 'manual'
        );
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."ledger_ref_type_enum" AS ENUM (
          'payment', 'expense', 'payroll', 'employee_payment',
          'payroll_adjustment', 'order', 'manual'
        );
      EXCEPTION WHEN duplicate_object THEN null; END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ledger_entries" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "transaction_id" uuid NOT NULL,
        "account" "public"."ledger_account_enum" NOT NULL,
        "debit" numeric(14,2) NOT NULL DEFAULT '0',
        "credit" numeric(14,2) NOT NULL DEFAULT '0',
        "entry_type" "public"."ledger_entry_type_enum" NOT NULL,
        "ref_type" "public"."ledger_ref_type_enum" NOT NULL,
        "ref_id" uuid,
        "occurred_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "note" text,
        "created_by_id" uuid,
        CONSTRAINT "PK_ledger_entries" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_ledger_debit_credit_nonneg"
          CHECK ("debit" >= 0 AND "credit" >= 0),
        CONSTRAINT "FK_ledger_created_by"
          FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ledger_company_account_date"
        ON "ledger_entries" ("company_id", "account", "occurred_at")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ledger_company_txn"
        ON "ledger_entries" ("company_id", "transaction_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_ledger_company_ref"
        ON "ledger_entries" ("company_id", "ref_type", "ref_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "ledger_entries"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."ledger_ref_type_enum"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."ledger_entry_type_enum"`,
    );
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."ledger_account_enum"`);
  }
}
