import { MigrationInterface, QueryRunner } from 'typeorm';

/** Xodimning «Topshirdim» belgisi va kassir kam qabul qilgan pulga javobi. */
export class CashHandoverEvidence1801200000000 implements MigrationInterface {
  name = 'CashHandoverEvidence1801200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "handed_over_at" timestamptz`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "cash_handover_shorts" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        "worker_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "cashier_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
        "payment_id" uuid NOT NULL,
        "remainder_payment_id" uuid NOT NULL,
        "expected_amount" numeric(14,2) NOT NULL,
        "accepted_amount" numeric(14,2) NOT NULL,
        "short_amount" numeric(14,2) NOT NULL,
        "cashier_note" text,
        "handed_over_at" timestamptz,
        "answer" varchar(16),
        "answer_note" text,
        "answered_at" timestamptz,
        "decision" varchar(16),
        "decision_note" text,
        "decided_by_id" uuid,
        "decided_at" timestamptz,
        "closed_at" timestamptz
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_cash_handover_shorts_company_worker" ON "cash_handover_shorts" ("company_id", "worker_id")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_cash_handover_shorts_open" ON "cash_handover_shorts" ("remainder_payment_id") WHERE "closed_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "cash_handover_shorts"`);
    await queryRunner.query(
      `ALTER TABLE "payments" DROP COLUMN IF EXISTS "handed_over_at"`,
    );
  }
}
