import { MigrationInterface, QueryRunner } from 'typeorm';

export class LogisticsModeChangedActivity1784701000000
  implements MigrationInterface
{
  name = 'LogisticsModeChangedActivity1784701000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'logistics_mode_changed'
    `);
  }

  public async down(): Promise<void> {
    // PostgreSQL ENUM qiymatini olib tashlash murakkab — qoldiriladi.
  }
}
