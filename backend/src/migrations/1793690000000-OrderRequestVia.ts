import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mijoz so'rovni qayerda to'ldirdi — bot qadamlari, Kabinet yoki AI
 * qoralamasi (`customer_order_requests.via`) va yuborilgan payt
 * (`submitted_at`). Eski yozuvlar bo'sh qoladi:
 * qayerdan kelgani saqlanmagan, taxmin qilinmaydi.
 */
export class OrderRequestVia1793690000000 implements MigrationInterface {
  name = 'OrderRequestVia1793690000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "via" varchar(8)`,
    );
    await q.query(
      `ALTER TABLE "customer_order_requests" ADD COLUMN IF NOT EXISTS "submitted_at" timestamptz`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "submitted_at"`);
    await q.query(`ALTER TABLE "customer_order_requests" DROP COLUMN IF EXISTS "via"`);
  }
}
