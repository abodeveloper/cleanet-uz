import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bekor qilish: sabab turi + bekor qilingan paytdagi holat.
 */
export class OrderCancelCategoryAndFromStatus1785500000000
  implements MigrationInterface
{
  name = 'OrderCancelCategoryAndFromStatus1785500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "cancel_reason_category" character varying(30),
        ADD COLUMN IF NOT EXISTS "cancelled_from_status" character varying(40)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP COLUMN IF EXISTS "cancelled_from_status",
        DROP COLUMN IF EXISTS "cancel_reason_category"
    `);
  }
}
