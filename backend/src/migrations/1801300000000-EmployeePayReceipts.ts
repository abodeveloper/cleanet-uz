import { MigrationInterface, QueryRunner } from 'typeorm';

/** Xodimga yozilgan pulni xodimning o'zi tasdiqlashi: «Oldim» / «Olmadim». */
export class EmployeePayReceipts1801300000000 implements MigrationInterface {
  name = 'EmployeePayReceipts1801300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "employee_pay_receipts" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        "worker_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "giver_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
        "payment_ids" uuid[] NOT NULL,
        "amount" numeric(14,2) NOT NULL,
        "paid_at" timestamptz NOT NULL,
        "is_bonus" boolean NOT NULL DEFAULT false,
        "note" text,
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
      `CREATE INDEX IF NOT EXISTS "IDX_employee_pay_receipts_company_worker" ON "employee_pay_receipts" ("company_id", "worker_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "employee_pay_receipts"`);
  }
}
