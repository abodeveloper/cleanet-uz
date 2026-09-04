import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kechish tasdiqlash navbati va rad etilganda xodim majburiyati.
 *
 * Barcha CREATE lar IDEMPOTENT: dev bazasida `DB_SYNCHRONIZE=true` bilan
 * jadval/enum allaqachon yaratilgan bo'lishi mumkin va migratsiya
 * «type already exists» bilan yiqilib, undan keyingi hamma migratsiyani
 * to'sib qo'yadi.
 */
export class WaiverApprovalWorkflow1788600000000 implements MigrationInterface {
  name = 'WaiverApprovalWorkflow1788600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."waiver_requests_status_enum" AS ENUM('pending', 'approved', 'rejected');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."waiver_requests_waive_type_enum" AS ENUM('threshold', 'uncollectible', 'goodwill', 'quality', 'error', 'other');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "waiver_requests" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "order_id" uuid NOT NULL,
        "requested_by_id" uuid NOT NULL,
        "requested_by_role" character varying(32) NOT NULL,
        "amount" numeric(14,2) NOT NULL,
        "reason" text NOT NULL,
        "waive_type" "public"."waiver_requests_waive_type_enum",
        "status" "public"."waiver_requests_status_enum" NOT NULL DEFAULT 'pending',
        "reviewed_by_id" uuid,
        "reviewed_at" TIMESTAMP WITH TIME ZONE,
        "reject_reason" text,
        CONSTRAINT "PK_waiver_requests" PRIMARY KEY ("id"),
        CONSTRAINT "FK_waiver_requests_order" FOREIGN KEY ("order_id")
          REFERENCES "orders"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_waiver_requests_requested_by" FOREIGN KEY ("requested_by_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_waiver_requests_reviewed_by" FOREIGN KEY ("reviewed_by_id")
          REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_waiver_requests_company_status"
        ON "waiver_requests" ("company_id", "status")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_waiver_requests_order" ON "waiver_requests" ("order_id")
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."staff_liabilities_status_enum" AS ENUM('open', 'settled');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."staff_liabilities_settlement_method_enum" AS ENUM('cash', 'payroll');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "staff_liabilities" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "worker_id" uuid NOT NULL,
        "order_id" uuid NOT NULL,
        "waiver_request_id" uuid,
        "amount" numeric(14,2) NOT NULL,
        "status" "public"."staff_liabilities_status_enum" NOT NULL DEFAULT 'open',
        "settlement_method" "public"."staff_liabilities_settlement_method_enum",
        "settled_at" TIMESTAMP WITH TIME ZONE,
        "settled_by_id" uuid,
        "settlement_note" text,
        CONSTRAINT "PK_staff_liabilities" PRIMARY KEY ("id"),
        CONSTRAINT "FK_staff_liabilities_worker" FOREIGN KEY ("worker_id")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_staff_liabilities_order" FOREIGN KEY ("order_id")
          REFERENCES "orders"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_staff_liabilities_waiver_request" FOREIGN KEY ("waiver_request_id")
          REFERENCES "waiver_requests"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_staff_liabilities_settled_by" FOREIGN KEY ("settled_by_id")
          REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_staff_liabilities_company_worker_status"
        ON "staff_liabilities" ("company_id", "worker_id", "status")
    `);

    for (const value of [
      'waiver_requested',
      'waiver_approved',
      'waiver_rejected',
      'staff_liability_created',
      'staff_liability_settled',
    ]) {
      await queryRunner.query(`
        ALTER TYPE "public"."order_activity_logs_activity_type_enum"
          ADD VALUE IF NOT EXISTS '${value}'
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "staff_liabilities"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."staff_liabilities_settlement_method_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."staff_liabilities_status_enum"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "waiver_requests"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."waiver_requests_waive_type_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."waiver_requests_status_enum"`,
    );
  }
}
