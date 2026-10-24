import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Haydovchining mijozga tashrifi (yetib keldi / ketdi / «oldim» paytidagi masofa). */
export class OrderVisits1792780000000 implements MigrationInterface {
  name = 'OrderVisits1792780000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'driver_arrived'
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "order_visits" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "order_id" uuid NOT NULL,
        "leg" character varying(10) NOT NULL,
        "driver_id" uuid,
        "vehicle_id" uuid,
        "arrived_at" TIMESTAMP WITH TIME ZONE,
        "confirmed_at" TIMESTAMP WITH TIME ZONE,
        "left_at" TIMESTAMP WITH TIME ZONE,
        "min_distance_m" real,
        "source" character varying(8),
        "action_at" TIMESTAMP WITH TIME ZONE,
        "action_distance_m" real,
        "suggest_lat" double precision,
        "suggest_lng" double precision,
        "finalized_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_order_visits" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_order_visits_leg" UNIQUE ("order_id", "leg"),
        CONSTRAINT "FK_order_visits_order" FOREIGN KEY ("order_id")
          REFERENCES "orders"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_order_visits_company" ON "order_visits" ("company_id", "created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "order_visits"`);
    // Enum qiymati o'chirilmaydi — mavjud jurnal qatorlari o'qilmay qolardi.
  }
}
