import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Javobsiz kiruvchi qo'ng'iroq → so'rovlar navbati.
 *
 * - `customer_order_requests.missed_calls` / `last_missed_call_at` — shu
 *   so'rovga bog'langan javobsiz qo'ng'iroqlar soni va oxirgisi (bir raqam
 *   bir necha marta qo'ng'iroq qilsa yangi so'rov ochilmaydi).
 * - `telephony_calls.order_request_id` — qo'ng'iroq qaysi so'rovga yozilgani;
 *   bo'sh bo'lsa hali ko'rilmagan (navbat uni ATOMAR egallaydi).
 */
export class MissedCallRequests1793370000000 implements MigrationInterface {
  name = 'MissedCallRequests1793370000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "missed_calls" integer NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "last_missed_call_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "telephony_calls" ADD COLUMN IF NOT EXISTS "order_request_id" uuid`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "telephony_calls" DROP COLUMN IF EXISTS "order_request_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "last_missed_call_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "missed_calls"`,
    );
  }
}
