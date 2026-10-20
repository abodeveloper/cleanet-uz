import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Korxonaning mijozlar uchun qo'shimcha aloqasi — telefonlar, Telegram, Instagram. */
export class CompanyContactLinks1792720000000 implements MigrationInterface {
  name = 'CompanyContactLinks1792720000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "contact_links" jsonb NOT NULL DEFAULT '{}'::jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "companies" DROP COLUMN IF EXISTS "contact_links"`);
  }
}
