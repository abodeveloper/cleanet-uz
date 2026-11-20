import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kanal va manba ajratildi (2026-11-20): murojaatda operator tanlagan kanal,
 * mijozda «Qayerdan bildi» so'ralgan payt va «Bilmayman» qiymati.
 */
export class ContactChannel1793550000000 implements MigrationInterface {
  name = 'ContactChannel1793550000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."customers_source_enum" ADD VALUE IF NOT EXISTS 'unknown'`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "channel" varchar(16)`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "source_asked_at" timestamptz`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customers" DROP COLUMN IF EXISTS "source_asked_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "channel"`,
    );
  }
}
