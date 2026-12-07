import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qo'shimcha xizmat («Yig'ib olish», «Solib berish»): narxi xizmatda
 * (`services.addons`), buyurtmada tanlangani nomi va narxi bilan muzlatiladi
 * (`orders.service_addons`). Eski yozuvlar o'zgarmaydi.
 */
export class ServiceAddons1796500000000 implements MigrationInterface {
  name = 'ServiceAddons1796500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "addons" jsonb NOT NULL DEFAULT '[]'`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "service_addons" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "service_addons"`,
    );
    await queryRunner.query(
      `ALTER TABLE "services" DROP COLUMN IF EXISTS "addons"`,
    );
  }
}
