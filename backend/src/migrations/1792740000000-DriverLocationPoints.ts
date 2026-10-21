import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Haydovchi joy nuqtalari — faqat yo'lda bo'lganda yoziladi. */
export class DriverLocationPoints1792740000000 implements MigrationInterface {
  name = 'DriverLocationPoints1792740000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "driver_location_points" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "lat" double precision NOT NULL,
        "lng" double precision NOT NULL,
        "accuracy" real,
        "speed" real,
        "recorded_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_driver_location_points" PRIMARY KEY ("id"),
        CONSTRAINT "FK_driver_location_points_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_driver_location_points_user_time" ON "driver_location_points" ("company_id", "user_id", "recorded_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_driver_location_points_time" ON "driver_location_points" ("recorded_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "driver_location_points"`);
  }
}
