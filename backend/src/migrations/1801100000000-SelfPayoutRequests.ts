import { MigrationInterface, QueryRunner } from 'typeorm';

/** Kassir o'ziga yozgan pul rahbar tasdiqlaguncha kutadigan so'rovlar. */
export class SelfPayoutRequests1801100000000 implements MigrationInterface {
  name = 'SelfPayoutRequests1801100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "self_payout_requests" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        "worker_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "kind" varchar(16) NOT NULL,
        "amount" numeric(14,2) NOT NULL,
        "payment_type" varchar(32),
        "paid_in_cash" boolean NOT NULL DEFAULT false,
        "source_place_id" uuid,
        "cash_close_id" uuid,
        "note" text,
        "status" varchar(16) NOT NULL DEFAULT 'pending',
        "reviewed_by_id" uuid,
        "reviewed_at" timestamptz,
        "reject_reason" text,
        "result_id" uuid
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_self_payout_requests_company_status" ON "self_payout_requests" ("company_id", "status")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_self_payout_requests_pending" ON "self_payout_requests" ("worker_id", "kind") WHERE "status" = 'pending'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "self_payout_requests"`);
  }
}
