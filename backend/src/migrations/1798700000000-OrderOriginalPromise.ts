import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `orders.original_promised_at` — keyinga ko'chirilgan muddatning birinchisi.
 * Eski buyurtmalar to'ldirilmaydi: ilgari ko'chirilgani faqat jurnalda turadi va
 * o'tgan oylar hisobotini hozir o'zgartirib yubormaymiz.
 */
export class OrderOriginalPromise1798700000000 implements MigrationInterface {
  name = 'OrderOriginalPromise1798700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "original_promised_at" timestamptz`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "original_promised_at"`,
    );
  }
}
