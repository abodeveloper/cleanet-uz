import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Rahbar hisobidagi zaxira — doim qolishi kerak bo'lgan pul. */
export class OwnerReserve1792410000000 implements MigrationInterface {
  name = 'OwnerReserve1792410000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "owner_reserve" numeric(14,2) NOT NULL DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "companies" DROP COLUMN IF EXISTS "owner_reserve"`);
  }
}
