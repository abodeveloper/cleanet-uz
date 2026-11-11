import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mijoz topilmagan borish: buyurtma qo'ng'iroq navbatiga ketadi va yangi vaqt
 * kelishilguncha haydovchilar navbatida turmaydi.
 */
export class OrderVisitFailed1793080000000 implements MigrationInterface {
  name = 'OrderVisitFailed1793080000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "visit_failed_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "visit_failed_reason" varchar(24)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP COLUMN IF EXISTS "visit_failed_at",
        DROP COLUMN IF EXISTS "visit_failed_reason"
    `);
  }
}
