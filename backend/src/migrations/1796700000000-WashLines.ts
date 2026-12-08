import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yuvish bo'limlari (Rotor, Nozik buyumlar): sexning ichida buyumlar o'z
 * bo'limiga boradi. Bo'limi yo'q korxonada hech narsa o'zgarmaydi.
 * `workshop_extra_jobs` — lavozimidan tashqari ishi (yuvuvchi qadoqlaydi).
 */
export class WashLines1796700000000 implements MigrationInterface {
  name = 'WashLines1796700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "wash_lines" jsonb NOT NULL DEFAULT '[]'`,
    );
    await queryRunner.query(
      `ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "wash_line_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "wash_line_ids" jsonb NOT NULL DEFAULT '[]'`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "workshop_extra_jobs" jsonb NOT NULL DEFAULT '[]'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "workshop_extra_jobs"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "wash_line_ids"`,
    );
    await queryRunner.query(
      `ALTER TABLE "services" DROP COLUMN IF EXISTS "wash_line_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "wash_lines"`,
    );
  }
}
