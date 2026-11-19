import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Instagram yuboruvchisining profil surati (havola, Meta CDN; 2026-11-19). */
export class InstagramProfilePic1793470000000 implements MigrationInterface {
  name = 'InstagramProfilePic1793470000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "instagram_profile_pic" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "instagram_profile_at" timestamptz`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "instagram_profile_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "instagram_profile_pic"`,
    );
  }
}
