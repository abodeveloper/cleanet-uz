import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * «Murojaatlar» bitta ish joyi (2026-11-19): issiq / iliq / sovuq toifasi
 * olib tashlandi — ustun ham. `source` varchar, `bot_chat` uchun migratsiya
 * kerak emas.
 */
export class OneIntakeWorkspace1793500000000 implements MigrationInterface {
  name = 'OneIntakeWorkspace1793500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "temperature"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "temperature" varchar(8)`,
    );
  }
}
