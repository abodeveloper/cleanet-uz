import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Kun yopishda yaratilgan topshirish — yopish va topshirish bitta amal. */
export class CashCloseHandover1792430000000 implements MigrationInterface {
  name = 'CashCloseHandover1792430000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "cash_close_records" ADD COLUMN IF NOT EXISTS "handover_transfer_id" uuid`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "cash_close_records" DROP COLUMN IF EXISTS "handover_transfer_id"`);
  }
}
