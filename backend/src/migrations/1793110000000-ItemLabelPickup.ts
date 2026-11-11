import { MigrationInterface, QueryRunner } from 'typeorm';

/** Haydovchi yorliqni mijoz uyida yopishtiradi: skaner yoki «printer ishlamadi». */
export class ItemLabelPickup1793110000000 implements MigrationInterface {
  name = 'ItemLabelPickup1793110000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_items"
        ADD COLUMN IF NOT EXISTS "pickup_scanned_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "label_skipped_at" timestamptz
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_items"
        DROP COLUMN IF EXISTS "pickup_scanned_at",
        DROP COLUMN IF EXISTS "label_skipped_at"
    `);
  }
}
