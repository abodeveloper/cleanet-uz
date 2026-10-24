import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Hududlar (geozona): doiralar, mashina holati va hodisa izohi (hudud nomi). */
export class VehicleZones1792790000000 implements MigrationInterface {
  name = 'VehicleZones1792790000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "vehicle_zones" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "name" character varying(60) NOT NULL,
        "kind" character varying(12) NOT NULL DEFAULT 'custom',
        "lat" double precision,
        "lng" double precision,
        "radius_m" integer NOT NULL,
        "is_base" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_vehicle_zones" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vehicle_zones_company" ON "vehicle_zones" ("company_id")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_vehicle_zones_workshop" ON "vehicle_zones" ("company_id") WHERE "kind" = 'workshop'`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "vehicle_zone_states" (
        "vehicle_id" uuid NOT NULL,
        "zone_id" uuid NOT NULL,
        "company_id" uuid NOT NULL,
        "inside" boolean,
        "pending" smallint NOT NULL DEFAULT 0,
        "fix_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        CONSTRAINT "PK_vehicle_zone_states" PRIMARY KEY ("vehicle_id", "zone_id"),
        CONSTRAINT "FK_vehicle_zone_states_vehicle" FOREIGN KEY ("vehicle_id")
          REFERENCES "vehicles"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_vehicle_zone_states_zone" FOREIGN KEY ("zone_id")
          REFERENCES "vehicle_zones"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `ALTER TABLE "vehicle_events" ADD COLUMN IF NOT EXISTS "detail" character varying(80)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "vehicle_events" DROP COLUMN IF EXISTS "detail"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "vehicle_zone_states"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "vehicle_zones"`);
  }
}
