import { MigrationInterface, QueryRunner } from 'typeorm';

export class CompanyTelegramBotDescription1785100000000
  implements MigrationInterface
{
  name = 'CompanyTelegramBotDescription1785100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "telegram_bot_description" character varying(512)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        DROP COLUMN IF EXISTS "telegram_bot_description"
    `);
  }
}
