import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qaytarish qo'ng'irog'i belgisi — «Mijozlar → Yo'qotilgan» dan
 * rejalashtirilgan murojaat. Shu belgi bilan «Natijalar» qaytarish
 * ishining samarasini sanaydi (qo'ng'iroq → gaplashildi → qaytdi).
 */
export class OrderRequestWinback1793580000000 implements MigrationInterface {
  name = 'OrderRequestWinback1793580000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "winback" boolean NOT NULL DEFAULT false`,
    );
    // Avval «Natijalar» dan rejalashtirilganlar — izohidan taniladi.
    await q.query(
      `UPDATE "customer_order_requests" SET "winback" = true
        WHERE "source" = 'outreach' AND "reject_reason" LIKE 'Odatdagi vaqtida qaytmagan%'`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "winback"`);
  }
}
