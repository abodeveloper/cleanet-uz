import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Mijoz telefonda aytgan taxminiy buyumlar («3 ta gilam») — `expected-items.util.ts`. */
export class OrderExpectedItems1799700000000 implements MigrationInterface {
  name = 'OrderExpectedItems1799700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "expected_items" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "expected_items"`,
    );
  }
}
