import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `orders.ready_at` — buyurtma tayyor bo'lgan payt. Tayyor bo'lish muddati
 * (`promised_at`) endi shu bilan solishtiriladi, yopilish bilan emas.
 *
 * To'ldirish: hamma tirik buyumi qadoqlangan yoki undan keyingi bosqichdagi
 * sex buyurtmasi — oxirgi qadoqlash vaqti (yo'q bo'lsa yopilish vaqti).
 * Kunlik ko'rsatkichlar («vaqtida») yangi ta'rif bilan qayta yig'ilsin deb
 * `business_day_stats` tozalanadi — birinchi o'qishda o'zi to'ldiriladi.
 */
export class OrderReadyAt1793160000000 implements MigrationInterface {
  name = 'OrderReadyAt1793160000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "ready_at" timestamptz`,
    );
    await queryRunner.query(`
      UPDATE "orders" o
         SET "ready_at" = COALESCE(s.packaged, o."completed_at")
        FROM (
          SELECT "order_id",
                 MAX("packaged_at") AS packaged,
                 bool_and("item_status" IN ('packaged', 'pending_storage', 'in_storage',
                   'ready_for_delivery', 'out_for_delivery', 'completed')) AS ready
            FROM "order_items"
           WHERE "item_status" NOT IN ('cancelled', 'lost')
           GROUP BY "order_id"
        ) s
       WHERE s."order_id" = o."id"
         AND s.ready
         AND o."fulfillment_mode" = 'workshop'
         AND o."ready_at" IS NULL
    `);
    await queryRunner.query(`DELETE FROM "business_day_stats"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN IF EXISTS "ready_at"`);
  }
}
