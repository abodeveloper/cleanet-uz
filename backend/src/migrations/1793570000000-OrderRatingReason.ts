import { MigrationInterface, QueryRunner } from 'typeorm';

/** Past baho sababi — botdagi tayyor tugmadan (`RATING_REASONS`). */
export class OrderRatingReason1793570000000 implements MigrationInterface {
  name = 'OrderRatingReason1793570000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "customer_rating_reason" varchar(32)`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "orders" DROP COLUMN IF EXISTS "customer_rating_reason"`);
  }
}
