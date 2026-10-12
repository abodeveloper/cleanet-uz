import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Davomat qurilmasi ULASH KODI bilan ulanadi: rahbar kompyuterda kod oladi,
 * planshetda kod kiritiladi. Ulanguncha `token_hash` bo'sh. Mavjud
 * qurilmalar ulangan deb belgilanadi (`paired_at = created_at`).
 */
export class KioskPairing1792640000000 implements MigrationInterface {
  name = 'KioskPairing1792640000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "attendance_kiosks" ALTER COLUMN "token_hash" DROP NOT NULL`,
    );
    await queryRunner.query(`
      ALTER TABLE "attendance_kiosks"
        ADD COLUMN IF NOT EXISTS "pairing_code_hash" varchar(64) NULL,
        ADD COLUMN IF NOT EXISTS "pairing_expires_at" timestamptz NULL,
        ADD COLUMN IF NOT EXISTS "paired_at" timestamptz NULL
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_attendance_kiosks_pairing" ON "attendance_kiosks" ("pairing_code_hash")`,
    );
    await queryRunner.query(
      `UPDATE "attendance_kiosks" SET "paired_at" = "created_at" WHERE "token_hash" IS NOT NULL AND "paired_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "attendance_kiosks" WHERE "token_hash" IS NULL`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_attendance_kiosks_pairing"`);
    await queryRunner.query(`
      ALTER TABLE "attendance_kiosks"
        DROP COLUMN IF EXISTS "paired_at",
        DROP COLUMN IF EXISTS "pairing_expires_at",
        DROP COLUMN IF EXISTS "pairing_code_hash"
    `);
    await queryRunner.query(
      `ALTER TABLE "attendance_kiosks" ALTER COLUMN "token_hash" SET NOT NULL`,
    );
  }
}
