import { MigrationInterface, QueryRunner } from 'typeorm';

/** Bosqich isbotlari: har bosqich alohida, ikki tomon bir-birini bosmaydi. */
export class ItemLabelProof1793120000000 implements MigrationInterface {
  name = 'ItemLabelProof1793120000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_items"
        ADD COLUMN IF NOT EXISTS "label_proofs" jsonb NOT NULL DEFAULT '{}'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order_items"
        DROP COLUMN IF EXISTS "label_proofs"
    `);
  }
}
