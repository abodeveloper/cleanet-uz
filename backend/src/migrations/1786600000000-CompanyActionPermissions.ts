import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Korxona sozlaydigan amal huquqlari.
 * Bo'sh `{}` — hozirgi xatti-harakat saqlanadi (katalogdagi default rollar),
 * ya'ni migratsiya hech kimning ruxsatini o'zgartirmaydi.
 */
export class CompanyActionPermissions1786600000000
  implements MigrationInterface
{
  name = 'CompanyActionPermissions1786600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "action_permissions" JSONB NOT NULL DEFAULT '{}'::jsonb
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "action_permissions"
    `);
  }
}
