import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qo'lda kiritilgan Click (kartaga o'tkazma) — qaysi kartaga. Ilgari
 * bunday pul daftarda umumiy «Click» hisobiga tushardi va Click merchant
 * tushumi bilan aralashib, qaysi kartada qancha pul borligi bilinmasdi.
 */
export class PaymentCardTarget1792360000000 implements MigrationInterface {
  name = 'PaymentCardTarget1792360000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "place_id" uuid`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "payments" DROP COLUMN IF EXISTS "place_id"`);
  }
}
