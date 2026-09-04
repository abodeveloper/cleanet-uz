import { MigrationInterface, QueryRunner } from 'typeorm';

/** Ustuvorlik: standart / tezkor / shoshilinch */
export class OrderPriorityUrgent1788100000000 implements MigrationInterface {
  name = 'OrderPriorityUrgent1788100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."orders_priority_enum" ADD VALUE IF NOT EXISTS 'urgent'
    `);
  }

  public async down(): Promise<void> {
    // PostgreSQL enum qiymatini olib tashlash qo'llab-quvvatlanmaydi.
  }
}
