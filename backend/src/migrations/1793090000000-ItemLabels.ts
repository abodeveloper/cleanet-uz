import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Buyum yorlig'i: yashirin kod, qabuldagi skaner belgisi, yorliq izi va
 * korxona sozlamasi. Standart o'chiq — hech bir korxonada oqim o'zgarmaydi.
 */
export class ItemLabels1793090000000 implements MigrationInterface {
  name = 'ItemLabels1793090000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "item_labels_enabled" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "item_labels_enabled_at" timestamptz
    `);
    await queryRunner.query(`
      ALTER TABLE "order_items"
        ADD COLUMN IF NOT EXISTS "label_code" varchar(12),
        ADD COLUMN IF NOT EXISTS "label_printed_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "intake_scanned_at" timestamptz
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_order_items_label_code"
        ON "order_items" ("company_id", "label_code")
        WHERE "label_code" IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "item_label_events" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL REFERENCES "companies"("id") ON DELETE CASCADE,
        "order_item_id" uuid REFERENCES "order_items"("id") ON DELETE CASCADE,
        "kind" varchar(12) NOT NULL,
        "method" varchar(8),
        "stage" varchar(12),
        "reason" text,
        "user_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_item_label_events_item"
        ON "item_label_events" ("order_item_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_item_label_events_failed"
        ON "item_label_events" ("company_id", "user_id", "created_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "item_label_events"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_order_items_label_code"`);
    await queryRunner.query(`
      ALTER TABLE "order_items"
        DROP COLUMN IF EXISTS "label_code",
        DROP COLUMN IF EXISTS "label_printed_at",
        DROP COLUMN IF EXISTS "intake_scanned_at"
    `);
    await queryRunner.query(`
      ALTER TABLE "companies"
        DROP COLUMN IF EXISTS "item_labels_enabled",
        DROP COLUMN IF EXISTS "item_labels_enabled_at"
    `);
  }
}
