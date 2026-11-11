import { MigrationInterface, QueryRunner } from 'typeorm';

/** Qadoqdagi yakuniy yorliq: narx, summa va «5/6» shu paytda aniq. */
export class ItemFinalLabel1793130000000 implements MigrationInterface {
  name = 'ItemFinalLabel1793130000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_items"
        ADD COLUMN IF NOT EXISTS "final_label_at" timestamptz
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_items"
        DROP COLUMN IF EXISTS "final_label_at"
    `);
  }
}
