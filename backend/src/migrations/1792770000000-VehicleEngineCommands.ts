import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Dvigatelni masofadan bloklash / yoqish jurnali (holat shu jadvaldan hisoblanadi). */
export class VehicleEngineCommands1792770000000 implements MigrationInterface {
  name = 'VehicleEngineCommands1792770000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "vehicle_engine_commands" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "vehicle_id" uuid NOT NULL,
        "tracker_unique_id" character varying(32) NOT NULL,
        "action" character varying(8) NOT NULL,
        "channel" character varying(8) NOT NULL,
        "status" character varying(12) NOT NULL,
        "reason" text,
        "requested_by_id" uuid,
        "requested_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "speed_kmh" real,
        "confirmed_at" TIMESTAMP WITH TIME ZONE,
        "result" character varying(200),
        CONSTRAINT "PK_vehicle_engine_commands" PRIMARY KEY ("id"),
        CONSTRAINT "FK_vehicle_engine_commands_vehicle" FOREIGN KEY ("vehicle_id")
          REFERENCES "vehicles"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_vehicle_engine_commands_user" FOREIGN KEY ("requested_by_id")
          REFERENCES "users"("id") ON DELETE SET NULL
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vehicle_engine_commands_vehicle" ON "vehicle_engine_commands" ("vehicle_id", "requested_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vehicle_engine_commands_tracker" ON "vehicle_engine_commands" ("tracker_unique_id", "requested_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "vehicle_engine_commands"`);
  }
}
