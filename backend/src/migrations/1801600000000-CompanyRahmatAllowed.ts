import { MigrationInterface, QueryRunner } from 'typeorm';

/** Rahmat'ni super admin har korxonaga alohida ochadi; sukut bo'yicha yopiq. */
export class CompanyRahmatAllowed1801600000000 implements MigrationInterface {
  name = 'CompanyRahmatAllowed1801600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "rahmat_allowed" boolean NOT NULL DEFAULT false`,
    );
    // Allaqachon ishlayotgan korxonada bo'lim yo'qolib qolmasin.
    await queryRunner.query(
      `UPDATE "companies" SET "rahmat_allowed" = true WHERE "rahmat_online_enabled" = true`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "rahmat_allowed"`,
    );
  }
}
