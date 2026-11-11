import { MigrationInterface, QueryRunner } from 'typeorm';

/** Xato yorliq kodi cheklovi korxona sozlamasiga chiqdi. 0 ta = o'chiq. */
export class ItemLabelLock1793100000000 implements MigrationInterface {
  name = 'ItemLabelLock1793100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "item_label_bad_limit" integer NOT NULL DEFAULT 10,
        ADD COLUMN IF NOT EXISTS "item_label_bad_window_minutes" integer NOT NULL DEFAULT 10
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        DROP COLUMN IF EXISTS "item_label_bad_limit",
        DROP COLUMN IF EXISTS "item_label_bad_window_minutes"
    `);
  }
}
