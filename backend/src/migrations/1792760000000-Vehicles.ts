import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Korxona mashinalari, trackerlari (o'rnatish tarixi), joy nuqtalari va kim qachon haydagani. */
export class Vehicles1792760000000 implements MigrationInterface {
  name = 'Vehicles1792760000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "vehicles" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "name" character varying(80) NOT NULL,
        "plate_number" character varying(20),
        "archived_at" TIMESTAMP WITH TIME ZONE,
        "last_lat" double precision,
        "last_lng" double precision,
        "last_speed" real,
        "last_course" real,
        "last_ignition" boolean,
        "last_fix_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_vehicles" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vehicles_company" ON "vehicles" ("company_id")`,
    );
    // Tracker — mashinaning maydoni EMAS, o'rnatish yozuvi (almashtirish tarixi).
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "vehicle_trackers" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "vehicle_id" uuid NOT NULL,
        "unique_id" character varying(32) NOT NULL,
        "sim_phone" character varying(20),
        "installed_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "removed_at" TIMESTAMP WITH TIME ZONE,
        "installed_by_id" uuid,
        "removed_by_id" uuid,
        "last_message_at" TIMESTAMP WITH TIME ZONE,
        "offline_since" TIMESTAMP WITH TIME ZONE,
        "power_cut_at" TIMESTAMP WITH TIME ZONE,
        "battery_level" real,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_vehicle_trackers" PRIMARY KEY ("id"),
        CONSTRAINT "FK_vehicle_trackers_vehicle" FOREIGN KEY ("vehicle_id")
          REFERENCES "vehicles"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vehicle_trackers_vehicle" ON "vehicle_trackers" ("vehicle_id", "installed_at")`,
    );
    // Bir mashinada bitta, bitta qurilma butun platformada bitta OCHIQ qator.
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_vehicle_trackers_open_vehicle" ON "vehicle_trackers" ("vehicle_id") WHERE "removed_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_vehicle_trackers_open_device" ON "vehicle_trackers" ("unique_id") WHERE "removed_at" IS NULL`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "vehicle_location_points" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "vehicle_id" uuid NOT NULL,
        "lat" double precision NOT NULL,
        "lng" double precision NOT NULL,
        "speed" real,
        "course" real,
        "ignition" boolean,
        "recorded_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_vehicle_location_points" PRIMARY KEY ("id"),
        CONSTRAINT "FK_vehicle_location_points_vehicle" FOREIGN KEY ("vehicle_id")
          REFERENCES "vehicles"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_vehicle_location_points_time" ON "vehicle_location_points" ("vehicle_id", "recorded_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vehicle_location_points_time" ON "vehicle_location_points" ("recorded_at")`,
    );

    // Tracker hodisalari (signallar va oflayn/onlayn) — faqat qo'shiladi.
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "vehicle_events" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "vehicle_id" uuid NOT NULL,
        "kind" character varying(24) NOT NULL,
        "occurred_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "lat" double precision,
        "lng" double precision,
        "speed" real,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_vehicle_events" PRIMARY KEY ("id"),
        CONSTRAINT "FK_vehicle_events_vehicle" FOREIGN KEY ("vehicle_id")
          REFERENCES "vehicles"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_vehicle_events" ON "vehicle_events" ("vehicle_id", "kind", "occurred_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vehicle_events_time" ON "vehicle_events" ("company_id", "occurred_at")`,
    );
    // Kunlik yig'indi (haydovchi bo'yicha) — nuqtalar 30 kunda o'chadi, oylik hisobot shu yerdan.
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "vehicle_day_stats" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "vehicle_id" uuid NOT NULL,
        "driver_id" uuid,
        "day" date NOT NULL,
        "distance_km" numeric(8,1) NOT NULL,
        "moving_minutes" integer NOT NULL,
        "idle_minutes" integer,
        "engine_minutes" integer,
        "computed_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_vehicle_day_stats" PRIMARY KEY ("id"),
        CONSTRAINT "FK_vehicle_day_stats_vehicle" FOREIGN KEY ("vehicle_id")
          REFERENCES "vehicles"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_vehicle_day_stats_driver" FOREIGN KEY ("driver_id")
          REFERENCES "users"("id") ON DELETE SET NULL
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vehicle_day_stats_company_day" ON "vehicle_day_stats" ("company_id", "day")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vehicle_day_stats_vehicle_day" ON "vehicle_day_stats" ("vehicle_id", "day")`,
    );

    // Kim qachondan qachongacha haydagani — haydovchi mashinaga doimiy bog'lanmaydi.
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "vehicle_assignments" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "vehicle_id" uuid NOT NULL,
        "driver_id" uuid NOT NULL,
        "started_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "ended_at" TIMESTAMP WITH TIME ZONE,
        "started_by_id" uuid,
        "ended_by_id" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_vehicle_assignments" PRIMARY KEY ("id"),
        CONSTRAINT "FK_vehicle_assignments_vehicle" FOREIGN KEY ("vehicle_id")
          REFERENCES "vehicles"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_vehicle_assignments_driver" FOREIGN KEY ("driver_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vehicle_assignments_vehicle_time" ON "vehicle_assignments" ("vehicle_id", "started_at")`,
    );
    // Mashinalar qoidalari (ish vaqtidan tashqari harakat, tezlik chegarasi).
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "vehicle_rules" jsonb NOT NULL DEFAULT '{}'::jsonb`,
    );
    // Haydovchi «qaysi mashinadasiz?» ga qaysi kuni javob bergan.
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "vehicle_answered_on" character varying(10)`,
    );
    // Bir mashinada bitta, bir haydovchida bitta OCHIQ qator.
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_vehicle_assignments_open_vehicle" ON "vehicle_assignments" ("vehicle_id") WHERE "ended_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_vehicle_assignments_open_driver" ON "vehicle_assignments" ("driver_id") WHERE "ended_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "vehicle_day_stats"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "vehicle_events"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "vehicle_assignments"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN IF EXISTS "vehicle_answered_on"`);
    await queryRunner.query(`ALTER TABLE "companies" DROP COLUMN IF EXISTS "vehicle_rules"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "vehicle_location_points"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "vehicle_trackers"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "vehicles"`);
  }
}
