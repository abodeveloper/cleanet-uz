import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Buyum qachon quriydi — yuvish yakunida bo'lim (yoki korxona) quritish
 * vaqtidan muzlatiladi. Bo'sh — eski yozuv: korxona `drying_hours` amal qiladi.
 */
export class ItemDryReadyAt1797400000000 implements MigrationInterface {
  name = 'ItemDryReadyAt1797400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "dry_ready_at" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP COLUMN IF EXISTS "dry_ready_at"`,
    );
  }
}
