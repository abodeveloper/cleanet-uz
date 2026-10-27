import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mashina joriy harakat holatini qachondan beri saqlaydi — ro'yxatda
 * «to'xtab turibdi · hozir» o'rniga «2 soatdan beri» chiqishi uchun.
 * Eski qatorlar: oxirgi nuqta vaqti (keyingi holat almashishida aniqlanadi).
 */
export class VehicleMotionSince1792970000000 implements MigrationInterface {
  name = 'VehicleMotionSince1792970000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "vehicles"
        ADD COLUMN IF NOT EXISTS "motion_since" TIMESTAMP WITH TIME ZONE
    `);
    await queryRunner.query(`
      UPDATE "vehicles"
         SET "motion_since" = "last_fix_at"
       WHERE "last_fix_at" IS NOT NULL
         AND "motion_since" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "vehicles" DROP COLUMN IF EXISTS "motion_since"
    `);
  }
}
