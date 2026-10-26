import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Biznes tahlili chegaralari — korxona sozlamasi. Bo'sh = bugungi
 * qotirilgan raqamlar, ya'ni mavjud korxonada hech narsa o'zgarmaydi.
 */
export class CompanyHealthRules1792940000000 implements MigrationInterface {
  name = 'CompanyHealthRules1792940000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "health_rules" jsonb NOT NULL DEFAULT '{}'::jsonb
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "health_rules"`,
    );
  }
}
