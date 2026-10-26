import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mashina navbatining izi: olish paytidagi joy tekshiruvi va topshirish
 * joyi (bazadan qancha uzoqda). Ilgari navbat qatorida faqat vaqt bor edi
 * va «kim, qayerdan olgan / qayerda qoldirgan?» degan savolga javob yo'q edi.
 */
export class VehicleAssignmentAudit1792890000000 implements MigrationInterface {
  name = 'VehicleAssignmentAudit1792890000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "vehicle_assignments"
        ADD COLUMN IF NOT EXISTS "start_check" character varying(8),
        ADD COLUMN IF NOT EXISTS "start_distance_m" integer,
        ADD COLUMN IF NOT EXISTS "end_source" character varying(8),
        ADD COLUMN IF NOT EXISTS "end_lat" double precision,
        ADD COLUMN IF NOT EXISTS "end_lng" double precision,
        ADD COLUMN IF NOT EXISTS "end_away_m" integer
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "vehicle_assignments"
        DROP COLUMN IF EXISTS "end_away_m",
        DROP COLUMN IF EXISTS "end_lng",
        DROP COLUMN IF EXISTS "end_lat",
        DROP COLUMN IF EXISTS "end_source",
        DROP COLUMN IF EXISTS "start_distance_m",
        DROP COLUMN IF EXISTS "start_check"
    `);
  }
}
