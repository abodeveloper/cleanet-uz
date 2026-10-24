import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Mashina ↔ haydovchi: doimiy haydovchi, kechasi uyda, navbat manbai/sababi va so'rovlar. */
export class VehicleHandover1792800000000 implements MigrationInterface {
  name = 'VehicleHandover1792800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "vehicles"
        ADD COLUMN IF NOT EXISTS "default_driver_id" uuid,
        ADD COLUMN IF NOT EXISTS "keeps_overnight" boolean NOT NULL DEFAULT false
    `);
    await queryRunner.query(`
      ALTER TABLE "vehicle_assignments"
        ADD COLUMN IF NOT EXISTS "source" character varying(10),
        ADD COLUMN IF NOT EXISTS "reason" character varying(200),
        ADD COLUMN IF NOT EXISTS "end_reason" character varying(200)
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "vehicle_handover_requests" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "vehicle_id" uuid NOT NULL,
        "requester_id" uuid NOT NULL,
        "holder_id" uuid,
        "status" character varying(12) NOT NULL DEFAULT 'pending',
        "block" character varying(12) NOT NULL,
        "presence" character varying(8) NOT NULL,
        "distance_m" integer,
        "note" character varying(200),
        "decided_by_id" uuid,
        "decided_at" TIMESTAMP WITH TIME ZONE,
        "decision_note" character varying(200),
        "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_vehicle_handover_requests" PRIMARY KEY ("id"),
        CONSTRAINT "FK_vehicle_handover_vehicle" FOREIGN KEY ("vehicle_id")
          REFERENCES "vehicles"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_vehicle_handover_requester" FOREIGN KEY ("requester_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vehicle_handover_vehicle" ON "vehicle_handover_requests" ("vehicle_id", "status")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_vehicle_handover_pending_requester" ON "vehicle_handover_requests" ("requester_id") WHERE "status" = 'pending'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "vehicle_handover_requests"`);
    await queryRunner.query(`
      ALTER TABLE "vehicle_assignments"
        DROP COLUMN IF EXISTS "end_reason",
        DROP COLUMN IF EXISTS "reason",
        DROP COLUMN IF EXISTS "source"
    `);
    await queryRunner.query(`
      ALTER TABLE "vehicles"
        DROP COLUMN IF EXISTS "keeps_overnight",
        DROP COLUMN IF EXISTS "default_driver_id"
    `);
  }
}
