import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mijozga va'da qilingan muddat — yetkazish rejasidan oldin ham ishlaydi.
 * Urgency (Bugun / Kechikkan) shu yoki delivery_scheduled_at dan hisoblanadi.
 */
export class OrderPromisedAt1787900000000 implements MigrationInterface {
  name = 'OrderPromisedAt1787900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
      ADD COLUMN IF NOT EXISTS "promised_at" TIMESTAMP WITH TIME ZONE
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders" DROP COLUMN IF EXISTS "promised_at"
    `);
  }
}
