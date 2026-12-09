import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sexdagi joy BUYUM darajasida ham: bitta buyurtmaning gilami «Rotor»
 * yoniga, pardasi «Nozik buyumlar» yoniga qo'yiladi. Bo'sh — buyurtmaning
 * `intake_location`'i amal qiladi (eski yozuvlar va bitta bo'limli qabul).
 */
export class ItemIntakeLocation1797000000000 implements MigrationInterface {
  name = 'ItemIntakeLocation1797000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "intake_location" character varying(50)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP COLUMN IF EXISTS "intake_location"`,
    );
  }
}
