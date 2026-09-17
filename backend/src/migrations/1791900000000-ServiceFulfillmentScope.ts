import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Xizmat katalogi — qaysi bajarish turida tanlanishi mumkin
 * (sex / joyida / ikkalasi). Default `both`: eski xizmatlar ochiq qoladi.
 */
export class ServiceFulfillmentScope1791900000000
  implements MigrationInterface
{
  name = 'ServiceFulfillmentScope1791900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."services_fulfillment_scope_enum" AS ENUM(
          'workshop',
          'on_site',
          'both'
        );
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      ALTER TABLE "services"
      ADD COLUMN IF NOT EXISTS "fulfillment_scope"
        "public"."services_fulfillment_scope_enum"
        NOT NULL DEFAULT 'both'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "services" DROP COLUMN IF EXISTS "fulfillment_scope"
    `);
    await queryRunner.query(`
      DROP TYPE IF EXISTS "public"."services_fulfillment_scope_enum"
    `);
  }
}
