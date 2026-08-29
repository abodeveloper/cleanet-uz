import { MigrationInterface, QueryRunner } from 'typeorm';

export class TelephonyRecordingStorage1786500000000
  implements MigrationInterface
{
  name = 'TelephonyRecordingStorage1786500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "telephony_calls"
        ADD COLUMN IF NOT EXISTS "recording_path" VARCHAR(512),
        ADD COLUMN IF NOT EXISTS "recording_size" BIGINT,
        ADD COLUMN IF NOT EXISTS "recording_fetched_at" TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS "recording_attempts" INTEGER NOT NULL DEFAULT 0
    `);

    // Yuklab olinishi kutilayotgan yozuvlarni tez topish uchun.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_telephony_calls_recording_pending"
        ON "telephony_calls" ("recording_attempts")
        WHERE "recording_id" IS NOT NULL AND "recording_path" IS NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "recording_retention_days" INTEGER NOT NULL DEFAULT 180
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "recording_retention_days"
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_telephony_calls_recording_pending"
    `);
    await queryRunner.query(`
      ALTER TABLE "telephony_calls"
        DROP COLUMN IF EXISTS "recording_attempts",
        DROP COLUMN IF EXISTS "recording_fetched_at",
        DROP COLUMN IF EXISTS "recording_size",
        DROP COLUMN IF EXISTS "recording_path"
    `);
  }
}
