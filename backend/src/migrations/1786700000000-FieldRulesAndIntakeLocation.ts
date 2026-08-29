import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * «Jismoniy joy» maydonlarining korxona sozlamasi + sexdagi joy ustuni.
 * Bo'sh `{}` — hozirgi xatti-harakat (javon va ombor joyi majburiy,
 * sexdagi joy o'chirilgan), ya'ni hech kimning oqimi o'zgarmaydi.
 */
export class FieldRulesAndIntakeLocation1786700000000
  implements MigrationInterface
{
  name = 'FieldRulesAndIntakeLocation1786700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "field_rules" JSONB NOT NULL DEFAULT '{}'::jsonb
    `);
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "intake_location" VARCHAR(50)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders" DROP COLUMN IF EXISTS "intake_location"
    `);
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "field_rules"
    `);
  }
}
