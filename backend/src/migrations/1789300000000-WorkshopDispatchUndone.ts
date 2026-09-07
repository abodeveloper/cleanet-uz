import { MigrationInterface, QueryRunner } from 'typeorm';

/** Sexdan berish duali — bir tomonni bekor qilish jurnal turi. */
export class WorkshopDispatchUndone1789300000000 implements MigrationInterface {
  name = 'WorkshopDispatchUndone1789300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'dispatch_undone'
    `);
  }

  public async down(): Promise<void> {
    // PostgreSQL enum qiymatini olib tashlash xavfli — qoldiriladi.
  }
}
