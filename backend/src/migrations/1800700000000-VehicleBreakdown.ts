import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * «Mashina buzildi»: nosozlik yozuvi, mashinadagi gilamni boshqa haydovchiga
 * o'tkazish va olib kelish haqi kimga tegishliligi (`pickup_collector_id`).
 */
export class VehicleBreakdown1800700000000 implements MigrationInterface {
  name = 'VehicleBreakdown1800700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "vehicle_faults" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "vehicle_id" uuid,
        "driver_id" uuid NOT NULL,
        "kind" character varying(8) NOT NULL,
        "note" character varying(300),
        "lat" double precision,
        "lng" double precision,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "stuck_at" TIMESTAMP WITH TIME ZONE,
        "decision" character varying(8),
        "decided_by_id" uuid,
        "decided_at" TIMESTAMP WITH TIME ZONE,
        "desk_closed_at" TIMESTAMP WITH TIME ZONE,
        "driver_freed_at" TIMESTAMP WITH TIME ZONE,
        "fixed_at" TIMESTAMP WITH TIME ZONE,
        "fixed_by_id" uuid,
        CONSTRAINT "PK_vehicle_faults" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vehicle_faults_company_open"
         ON "vehicle_faults" ("company_id") WHERE "fixed_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vehicle_faults_vehicle" ON "vehicle_faults" ("vehicle_id")`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "cargo_handoffs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "fault_id" uuid NOT NULL,
        "order_id" uuid NOT NULL,
        "leg" character varying(8) NOT NULL,
        "from_driver_id" uuid NOT NULL,
        "to_driver_id" uuid NOT NULL,
        "created_by_id" uuid NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "started_at" TIMESTAMP WITH TIME ZONE,
        "status" character varying(10) NOT NULL DEFAULT 'pending',
        "decided_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_cargo_handoffs" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_cargo_handoffs_open"
         ON "cargo_handoffs" ("order_id", "leg") WHERE "status" = 'pending'`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_cargo_handoffs_company" ON "cargo_handoffs" ("company_id", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_cargo_handoffs_fault" ON "cargo_handoffs" ("fault_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "pickup_collector_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "FK_orders_pickup_collector"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "FK_orders_pickup_collector"
         FOREIGN KEY ("pickup_collector_id") REFERENCES "users"("id") ON DELETE SET NULL`,
    );
    // Kamdan-kam to'ladi: haq so'rovlari shu haydovchining o'tkazilgan ishini topsin.
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_orders_pickup_collector"
         ON "orders" ("pickup_collector_id") WHERE "pickup_collector_id" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_orders_pickup_collector"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "pickup_collector_id"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "cargo_handoffs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "vehicle_faults"`);
  }
}
