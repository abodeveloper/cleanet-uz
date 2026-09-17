import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cleanet brendi uchun platforma aloqa defaultlari + Telegram kanal maydoni.
 * Eski SmartWash qiymatlari (placeholder / seed) ustiga yoziladi.
 */
export class PlatformContactsCleanetDefaults1791700000000
  implements MigrationInterface
{
  name = 'PlatformContactsCleanetDefaults1791700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "contact_telegram_channel" character varying(100)
    `);

    await queryRunner.query(`
      UPDATE "platform_settings"
      SET
        "support_phone" = '+998935221776',
        "sales_phone" = '+998935221776',
        "contact_telegram" = '@Abbosbek_Ibragimof',
        "contact_telegram_channel" = '@cleanet_uz',
        "contact_email" = 'abodeveloper2811@gmail.com',
        "contact_instagram" = '@cleanet.uz',
        "contact_website" = 'cleanet.uz',
        "platform_version" = COALESCE("platform_version", '1.0.0')
      WHERE "id" = 'default'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "contact_telegram_channel"
    `);
  }
}
