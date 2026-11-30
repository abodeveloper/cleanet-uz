import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * SMS jo'natma qatoriga qisqa raqam (`ref`) — Eskiz `send-batch` da
 * `user_sms_id` ko'pi bilan 12 belgi (hujjat, 2026-11-30); uuid (36) sig'masdi
 * va yetkazish holati qatorga bog'lanmasdi.
 */
export class PromoSmsDeliveryRef1793900000000 implements MigrationInterface {
  name = 'PromoSmsDeliveryRef1793900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "promo_sms_deliveries" ADD COLUMN IF NOT EXISTS "ref" BIGSERIAL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_promo_sms_deliveries_ref" ON "promo_sms_deliveries" ("ref")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_promo_sms_deliveries_ref"`,
    );
    await queryRunner.query(
      `ALTER TABLE "promo_sms_deliveries" DROP COLUMN IF EXISTS "ref"`,
    );
  }
}
