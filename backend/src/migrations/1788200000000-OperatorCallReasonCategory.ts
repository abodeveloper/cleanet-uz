import { MigrationInterface, QueryRunner } from 'typeorm';

/** Operator qo'ng'irog'i: keyinroq / rad etish sabab kodi. */
export class OperatorCallReasonCategory1788200000000
  implements MigrationInterface
{
  name = 'OperatorCallReasonCategory1788200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "customer_follow_ups"
      ADD COLUMN IF NOT EXISTS "reason_category" character varying(64)
    `);
    await queryRunner.query(`
      ALTER TABLE "customer_call_logs"
      ADD COLUMN IF NOT EXISTS "reason_category" character varying(64)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "customer_call_logs"
      DROP COLUMN IF EXISTS "reason_category"
    `);
    await queryRunner.query(`
      ALTER TABLE "customer_follow_ups"
      DROP COLUMN IF EXISTS "reason_category"
    `);
  }
}
