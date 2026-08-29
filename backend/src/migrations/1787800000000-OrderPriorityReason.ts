import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tezkor (express) buyurtma sababi — xodim nima uchun shoshilishini
 * og‘zaki eshitmasdan ko‘radi. Oddiy buyurtmada null.
 */
export class OrderPriorityReason1787800000000 implements MigrationInterface {
  name = 'OrderPriorityReason1787800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
      ADD COLUMN IF NOT EXISTS "priority_reason" character varying(500)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders" DROP COLUMN IF EXISTS "priority_reason"
    `);
  }
}
