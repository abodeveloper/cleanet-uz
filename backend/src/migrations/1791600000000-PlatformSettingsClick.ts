import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Platforma Click merchant sozlamalari + obuna invoice uchun prepare id.
 * Tenant → platforma SaaS to‘lovi (SHOP API Prepare/Complete).
 */
export class PlatformSettingsClick1791600000000 implements MigrationInterface {
  name = 'PlatformSettingsClick1791600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "click_enabled" boolean NOT NULL DEFAULT false
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "click_merchant_id" character varying(64)
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "click_service_id" character varying(64)
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "click_merchant_user_id" character varying(64)
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "click_secret_key" character varying(255)
    `);
    await queryRunner.query(`
      ALTER TABLE "subscription_invoices"
      ADD COLUMN IF NOT EXISTS "external_prepare_id" bigint
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "subscription_invoices"
      DROP COLUMN IF EXISTS "external_prepare_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "click_secret_key"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "click_merchant_user_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "click_service_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "click_merchant_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "click_enabled"
    `);
  }
}
