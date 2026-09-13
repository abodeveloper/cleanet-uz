import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kunlik ish jarayoni rahbari roli — operatsiya to‘liq, pul/sozlama yo‘q.
 * down() da enum qiymati o‘chirilmaydi (Postgres mavjud qatorlarni buzadi).
 */
export class UserRoleManager1791200000000 implements MigrationInterface {
  name = 'UserRoleManager1791200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."users_role_enum"
        ADD VALUE IF NOT EXISTS 'manager'
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Enum qiymatini olib tashlash mavjud qatorlarni o‘qilmas qiladi.
  }
}
