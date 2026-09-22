import { MigrationInterface, QueryRunner } from 'typeorm';

export class CustomerBlacklist1788400000000 implements MigrationInterface {
  name = 'CustomerBlacklist1788400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "customers"
      ADD COLUMN IF NOT EXISTS "is_blacklisted" boolean NOT NULL DEFAULT false
    `);

    const [{ hasBlacklistEnum }] = await queryRunner.query(`
      SELECT EXISTS (
        SELECT 1
        FROM pg_enum e
        JOIN pg_type t ON e.enumtypid = t.oid
        WHERE t.typname = 'customers_segment_enum'
          AND e.enumlabel = 'blacklist'
      ) AS "hasBlacklistEnum"
    `);

    if (!hasBlacklistEnum) {
      return;
    }

    await queryRunner.query(`
      UPDATE "customers"
      SET "is_blacklisted" = true
      WHERE "segment"::text = 'blacklist'
    `);

    await queryRunner.query(`
      UPDATE "customers"
      SET "segment" = 'narx'
      WHERE "segment"::text = 'blacklist'
    `);

    // Ustunda DEFAULT bor (CustomerSegment.NARX) — Postgres eski enum
    // tipidagi defaultni yangisiga avtomatik cast qila olmaydi ("default
    // for column ... cannot be cast automatically"), shuning uchun avval
    // olib tashlanadi, tip almashtirilgandan keyin yangi tip bilan qaytadan
    // qo'yiladi.
    await queryRunner.query(`
      ALTER TABLE "customers" ALTER COLUMN "segment" DROP DEFAULT
    `);
    await queryRunner.query(`
      ALTER TYPE "public"."customers_segment_enum" RENAME TO "customers_segment_enum_old"
    `);
    await queryRunner.query(`
      CREATE TYPE "public"."customers_segment_enum" AS ENUM('narx', 'sifat', 'premium')
    `);
    await queryRunner.query(`
      ALTER TABLE "customers"
      ALTER COLUMN "segment" TYPE "public"."customers_segment_enum"
      USING "segment"::text::"public"."customers_segment_enum"
    `);
    await queryRunner.query(`
      ALTER TABLE "customers"
      ALTER COLUMN "segment" SET DEFAULT 'narx'::"public"."customers_segment_enum"
    `);
    await queryRunner.query(`DROP TYPE "public"."customers_segment_enum_old"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const [{ hasBlacklistEnum }] = await queryRunner.query(`
      SELECT EXISTS (
        SELECT 1
        FROM pg_enum e
        JOIN pg_type t ON e.enumtypid = t.oid
        WHERE t.typname = 'customers_segment_enum'
          AND e.enumlabel = 'blacklist'
      ) AS "hasBlacklistEnum"
    `);

    if (!hasBlacklistEnum) {
      await queryRunner.query(`
        ALTER TABLE "customers" ALTER COLUMN "segment" DROP DEFAULT
      `);
      await queryRunner.query(`
        ALTER TYPE "public"."customers_segment_enum" RENAME TO "customers_segment_enum_old"
      `);
      await queryRunner.query(`
        CREATE TYPE "public"."customers_segment_enum" AS ENUM('narx', 'sifat', 'premium', 'blacklist')
      `);
      await queryRunner.query(`
        ALTER TABLE "customers"
        ALTER COLUMN "segment" TYPE "public"."customers_segment_enum"
        USING "segment"::text::"public"."customers_segment_enum"
      `);
      await queryRunner.query(`
        ALTER TABLE "customers"
        ALTER COLUMN "segment" SET DEFAULT 'narx'::"public"."customers_segment_enum"
      `);
      await queryRunner.query(`
        UPDATE "customers"
        SET "segment" = 'blacklist'
        WHERE "is_blacklisted" = true
      `);
      await queryRunner.query(`DROP TYPE "public"."customers_segment_enum_old"`);
    }

    await queryRunner.query(`
      ALTER TABLE "customers" DROP COLUMN IF EXISTS "is_blacklisted"
    `);
  }
}
