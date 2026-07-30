import { MigrationInterface, QueryRunner } from 'typeorm';

export class TelegramUsernameAndLinkedPhone1785300000000
  implements MigrationInterface
{
  name = 'TelegramUsernameAndLinkedPhone1785300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "customers"
        ADD COLUMN IF NOT EXISTS "telegram_username" character varying(64),
        ADD COLUMN IF NOT EXISTS "telegram_linked_phone" character varying(20)
    `);
    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "telegram_username" character varying(64)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "customers"
        DROP COLUMN IF EXISTS "telegram_username",
        DROP COLUMN IF EXISTS "telegram_linked_phone"
    `);
    await queryRunner.query(`
      ALTER TABLE "users" DROP COLUMN IF EXISTS "telegram_username"
    `);
  }
}
