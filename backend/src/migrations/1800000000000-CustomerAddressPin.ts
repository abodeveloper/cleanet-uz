import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mijoz manzillari — xodim ham qo'shadigan bitta ro'yxat. Nuqta ixtiyoriy
 * (telefonda faqat matn aytiladi), `pin_source` — nuqta qanchalik ishonchli
 * (`pin-source.util.ts`); `null` — mijozning o'zi belgilagan eski yozuvlar.
 */
export class CustomerAddressPin1800000000000 implements MigrationInterface {
  name = 'CustomerAddressPin1800000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_addresses"
         ADD COLUMN IF NOT EXISTS "pin_source" varchar(16),
         ALTER COLUMN "lat" DROP NOT NULL,
         ALTER COLUMN "lng" DROP NOT NULL`,
    );
  }

  /** `NOT NULL` qaytarilmaydi: nuqtasiz yozuvlar bo'lishi mumkin. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_addresses" DROP COLUMN IF EXISTS "pin_source"`,
    );
  }
}
