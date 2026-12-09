import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Buyumning sexdagi qabul joyi QAYSI HUDUDDA (quritish va javon bilan bir
 * xil). Bo'sh — «Umumiy» hudud.
 */
export class ItemIntakeArea1797300000000 implements MigrationInterface {
  name = 'ItemIntakeArea1797300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "intake_area_id" character varying(64)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP COLUMN IF EXISTS "intake_area_id"`,
    );
  }
}
