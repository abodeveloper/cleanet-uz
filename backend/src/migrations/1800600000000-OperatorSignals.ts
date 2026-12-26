import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Operator qo'ng'iroqchasi: «Menga tegishli» / «Umumiy» va takror holatning
 * bitta qatori (`operator-tab.ts`). Operatorlardagi eski kuzatuv xabarlari ham
 * «Umumiy» ga o'tadi — aks holda birinchi kuni 50 ta logistika xabari «menga
 * tegishli» bo'lib turardi. Indeks — «Siz ochgan buyurtmalar» uchun.
 */
export class OperatorSignals1800600000000 implements MigrationInterface {
  name = 'OperatorSignals1800600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "shared" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "repeat_key" character varying(60)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_notifications_repeat_key"
         ON "notifications" ("recipient_id", "repeat_key") WHERE "repeat_key" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_orders_company_operator" ON "orders" ("company_id", "operator_id")`,
    );
    await queryRunner.query(
      `UPDATE "notifications" n SET "shared" = true
         FROM "users" u
        WHERE u."id" = n."recipient_id" AND u."role" = 'operator'
          AND (n."type" ~ '^(logistics|promise|express|urgent|item|storage|intake|dispatch|pickup|delivery|on_site|payment|order_item|order_urgent|order_type|vehicle|debt|loss_case)_'
               OR n."type" IN ('order_created', 'order_claimed', 'order_packaged', 'order_closed', 'order_items_added',
                               'order_marked_urgent', 'returned_from_delivery', 'returned_for_rewash',
                               'customer_dropoff_waiting', 'amount_waived'))`,
    );
    // Bir xil gap o'nlab qator bo'lib turibdi: eng yangisi qoladi va keyin shu
    // qatorning o'zi yangilanadi, eskilari o'qilgan bo'ladi.
    await queryRunner.query(
      `WITH ranked AS (
         SELECT n."id", n."type", row_number() OVER (PARTITION BY n."recipient_id", n."type" ORDER BY n."created_at" DESC) AS rn
           FROM "notifications" n
           JOIN "users" u ON u."id" = n."recipient_id" AND u."role" = 'operator'
          WHERE n."type" IN ('logistics_driver_shortage', 'promise_deadline_overdue')
       )
       UPDATE "notifications" n
          SET "repeat_key" = CASE WHEN r.rn = 1 THEN
                (CASE r."type" WHEN 'logistics_driver_shortage' THEN 'driver_shortage' ELSE 'promise_overdue' END) END,
              "is_read" = n."is_read" OR r.rn > 1,
              "read_at" = CASE WHEN r.rn > 1 AND NOT n."is_read" THEN now() ELSE n."read_at" END
         FROM ranked r WHERE r."id" = n."id"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_orders_company_operator"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_notifications_repeat_key"`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" DROP COLUMN IF EXISTS "repeat_key"`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" DROP COLUMN IF EXISTS "shared"`,
    );
  }
}
