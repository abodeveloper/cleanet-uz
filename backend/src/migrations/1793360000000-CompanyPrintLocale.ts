import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Chop etiladigan qog'oz tili — korxona sozlamasi (standart o'zbek lotin). */
export class CompanyPrintLocale1793360000000 implements MigrationInterface {
  name = 'CompanyPrintLocale1793360000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "print_locale" character varying(10) NOT NULL DEFAULT 'uz-Latn'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "companies" DROP COLUMN IF EXISTS "print_locale"`);
  }
}
