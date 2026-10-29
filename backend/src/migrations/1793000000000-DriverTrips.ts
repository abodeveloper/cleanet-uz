import { MigrationInterface, QueryRunner } from 'typeorm';

/** Haydovchi safari va to'xtashlari (`driver-trip.entity.ts`). */
export class DriverTrips1793000000000 implements MigrationInterface {
  name = 'DriverTrips1793000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "driver_trips" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "driver_id" uuid NOT NULL,
        "started_at" timestamptz NOT NULL,
        "returning_at" timestamptz,
        "return_reason" varchar(16),
        "ended_at" timestamptz,
        "end_reason" varchar(16),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_driver_trips" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_driver_trips_open"
        ON "driver_trips" ("company_id", "driver_id") WHERE "ended_at" IS NULL
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "driver_trip_pauses" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "trip_id" uuid NOT NULL,
        "driver_id" uuid NOT NULL,
        "reason" varchar(12) NOT NULL,
        "planned_minutes" int NOT NULL,
        "started_at" timestamptz NOT NULL,
        "ended_at" timestamptz,
        CONSTRAINT "PK_driver_trip_pauses" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_driver_trip_pauses_trip" ON "driver_trip_pauses" ("trip_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "driver_trip_pauses"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "driver_trips"`);
  }
}
