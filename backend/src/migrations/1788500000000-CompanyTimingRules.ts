import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Korxona sozlaydigan vaqt qoidalari: quritish muddati, eslatma oldindan
 * berish vaqti, tezkor buyurtma kutish chegaralari.
 *
 * Bo'sh `{}` = katalogdagi defaultlar (`common/settings/timing-rules.ts`),
 * ya'ni mavjud korxonalarda xatti-harakat o'zgarmaydi.
 */
export class CompanyTimingRules1788500000000 implements MigrationInterface {
  name = 'CompanyTimingRules1788500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
      ADD COLUMN IF NOT EXISTS "timing_rules" jsonb NOT NULL DEFAULT '{}'::jsonb
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "timing_rules"
    `);
  }
}
