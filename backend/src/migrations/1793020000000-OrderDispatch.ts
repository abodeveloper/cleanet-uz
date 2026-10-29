import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Buyurtmalarni haydovchilarga TAQSIMLASH:
 * - `orders.*_assign_source` — kim bergan (dispetcher / tizim / o'zi oldi);
 * - `orders.dispatch_block` — tizim nega bera olmadi (navbatda ko'rinadi);
 * - `companies.dispatch_rules` — usul (qo'lda / tavsiya / avtomatik);
 * - `order_driver_returns` — haydovchi qaytargan buyurtmalar (sababi bilan);
 * - `order_transfer_requests` — haydovchidan haydovchiga berish so'rovi.
 */
export class OrderDispatch1793020000000 implements MigrationInterface {
  name = 'OrderDispatch1793020000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "pickup_assign_source" varchar(8),
        ADD COLUMN IF NOT EXISTS "delivery_assign_source" varchar(8),
        ADD COLUMN IF NOT EXISTS "dispatch_block" varchar(24),
        ADD COLUMN IF NOT EXISTS "dispatch_checked_at" timestamptz
    `);
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "dispatch_rules" jsonb NOT NULL DEFAULT '{}'::jsonb`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "order_driver_returns" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "company_id" uuid NOT NULL,
        "order_id" uuid NOT NULL,
        "leg" varchar(8) NOT NULL,
        "driver_id" uuid NOT NULL,
        "source" varchar(8),
        "reason" varchar(16),
        "note" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_order_driver_returns" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_order_driver_returns_driver" ON "order_driver_returns" ("company_id", "driver_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_order_driver_returns_order" ON "order_driver_returns" ("order_id", "leg")`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "order_transfer_requests" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "company_id" uuid NOT NULL,
        "order_id" uuid NOT NULL,
        "leg" varchar(8) NOT NULL,
        "from_driver_id" uuid NOT NULL,
        "to_driver_id" uuid NOT NULL,
        "status" varchar(12) NOT NULL DEFAULT 'pending',
        "note" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "expires_at" timestamptz NOT NULL,
        "decided_at" timestamptz,
        CONSTRAINT "PK_order_transfer_requests" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_order_transfer_requests_open" ON "order_transfer_requests" ("order_id", "leg") WHERE "status" = 'pending'`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_order_transfer_requests_to" ON "order_transfer_requests" ("company_id", "to_driver_id", "status")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "order_transfer_requests"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "order_driver_returns"`);
    await queryRunner.query(`ALTER TABLE "companies" DROP COLUMN IF EXISTS "dispatch_rules"`);
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP COLUMN IF EXISTS "dispatch_checked_at",
        DROP COLUMN IF EXISTS "dispatch_block",
        DROP COLUMN IF EXISTS "delivery_assign_source",
        DROP COLUMN IF EXISTS "pickup_assign_source"
    `);
  }
}
