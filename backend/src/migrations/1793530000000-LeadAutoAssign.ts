import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Murojaatlarni operatorlarga avtomatik taqsimlash sozlamasi (2026-11-20). */
export class LeadAutoAssign1793530000000 implements MigrationInterface {
  name = 'LeadAutoAssign1793530000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "lead_auto_assign" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "companies" DROP COLUMN IF EXISTS "lead_auto_assign"`);
  }
}
