import type { MigrationInterface, QueryRunner } from 'typeorm';

/** «Yo'l» tugmasi qaysi ilovani ochadi — Yandex (default) yoki Google. */
export class CompanyNavigationApp1792730000000 implements MigrationInterface {
  name = 'CompanyNavigationApp1792730000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "navigation_app" varchar(16) NOT NULL DEFAULT 'yandex'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "companies" DROP COLUMN IF EXISTS "navigation_app"`);
  }
}
