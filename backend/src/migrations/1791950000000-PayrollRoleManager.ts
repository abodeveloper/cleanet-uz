import { MigrationInterface, QueryRunner } from 'typeorm';

/** payroll_entries.role — menejer (yuvish+qadoqlash + asosiy maosh). */
export class PayrollRoleManager1791950000000 implements MigrationInterface {
  name = 'PayrollRoleManager1791950000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "payroll_entries_role_enum"
        ADD VALUE IF NOT EXISTS 'manager'
    `);
  }

  public async down(): Promise<void> {
    // Postgres enum qiymatini olib tashlash xavfli — qoldiriladi.
  }
}
