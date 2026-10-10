import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Demo korxona belgisi (`companies.is_demo`).
 *
 * Ko'rsatish/sinov uchun ochilgan korxona ichida buyurtma va to'lov
 * to'planadi, lekin ular haqiqiy mijoz ma'lumoti emas. Belgisiz bunday
 * korxonani o'chirish uchun arxivda saqlash muddatini (365 kun) kutish
 * kerak edi. Default `false` — mavjud korxonalar o'zgarmaydi.
 */
export class CompanyDemoFlag1792610000000 implements MigrationInterface {
  name = 'CompanyDemoFlag1792610000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "is_demo" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "is_demo"`,
    );
  }
}
