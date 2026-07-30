import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Chiqim turi: ovqatlanish (xodim / jamoa ovqati).
 */
export class ExpenseCategoryFood1785400000000 implements MigrationInterface {
  name = 'ExpenseCategoryFood1785400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."expenses_category_enum"
        ADD VALUE IF NOT EXISTS 'food'
    `);
  }

  public async down(): Promise<void> {
    // PostgreSQL enum qiymatini olib tashlash murakkab — qoldiriladi.
  }
}
