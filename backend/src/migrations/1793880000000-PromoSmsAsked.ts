import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Botda aksiya SMS'i roziligi bir marta so'raladi — so'ralgan payt. */
export class PromoSmsAsked1793880000000 implements MigrationInterface {
  name = 'PromoSmsAsked1793880000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "promo_sms_asked_at" timestamptz`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN IF EXISTS "promo_sms_asked_at"`);
  }
}
