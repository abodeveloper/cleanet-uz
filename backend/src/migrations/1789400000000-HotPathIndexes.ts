import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Issiq yo'llardagi yetishmayotgan indekslar.
 *
 * Postgres chet kalit (FK) ustunini AVTOMATIK indekslamaydi, shuning uchun
 * `order_items.order_id` va `payments.order_id` bo'yicha har o'qish
 * ketma-ket skan (seq scan) bo'lardi — ya'ni har bir buyurtma tafsiloti,
 * `recalculateOrderTotal`, `syncOrderStatus` va haydovchi ro'yxatidagi
 * `NOT EXISTS (... FROM order_items ...)` butun jadvalni o'qirdi.
 *
 * Qolganlari — ro'yxat/navbat sahifalarining haqiqiy WHERE naqshlari
 * (`orders.service.ts`, `payments.service.ts` dagi query builder'lar).
 *
 * CONCURRENTLY ATAYLAB ishlatilmadi: TypeORM migratsiyani tranzaksiyada
 * bajaradi, CONCURRENTLY esa tranzaksiya ichida ishlamaydi. Jadvallar hali
 * kichik; keyinchalik katta bazada indeks qo'shilsa qo'lda CONCURRENTLY bilan
 * yaratib, bu yerga IF NOT EXISTS bo'lgani uchun bemalol o'tkazib yuboriladi.
 */
export class HotPathIndexes1789400000000 implements MigrationInterface {
  name = 'HotPathIndexes1789400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ===== order_items =====
    // FK bo'yicha indeks — eng ko'p ishlatiladigan bog'lanish
    // (relations: ['items'], NOT EXISTS tekshiruvlari).
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_order_items_order"
        ON "order_items" ("order_id")
    `);
    // Sex navbati: item.companyId = X AND item.itemStatus = Y.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_order_items_company_status"
        ON "order_items" ("company_id", "item_status")
    `);

    // ===== orders =====
    // Eng ko'p uchraydigan filtr — barcha navbat/ro'yxat sahifalari.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_orders_company_status"
        ON "orders" ("company_id", "status")
    `);
    // Ro'yxatning standart tartibi va sana oralig'i bo'yicha hisobotlar.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_orders_company_created"
        ON "orders" ("company_id", "created_at")
    `);
    // Mijoz kartochkasi va qarz hisoblari.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_orders_company_customer"
        ON "orders" ("company_id", "customer_id")
    `);
    // Haydovchi vazifalari — olib kelish.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_orders_company_driver_status"
        ON "orders" ("company_id", "driver_id", "status")
        WHERE "driver_id" IS NOT NULL
    `);
    // Haydovchi vazifalari — yetkazish.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_orders_company_delivery_driver_status"
        ON "orders" ("company_id", "delivery_driver_id", "status")
        WHERE "delivery_driver_id" IS NOT NULL
    `);

    // ===== payments =====
    // Bu jadvalda PK'dan boshqa indeks umuman yo'q edi.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_payments_order"
        ON "payments" ("order_id")
    `);
    // Kassaga topshirilmagan to'lovlar ro'yxati (har kassa sahifasida).
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_payments_company_status_created"
        ON "payments" ("company_id", "status", "created_at")
    `);
    // «Mening topshirmalarim» — xodimning o'zi yig'gan to'lovlari.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_payments_company_collected_status"
        ON "payments" ("company_id", "collected_by_id", "status")
        WHERE "collected_by_id" IS NOT NULL
    `);
    // To'lovlar ro'yxati va kassa/hisobot sana oralig'i.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_payments_company_created"
        ON "payments" ("company_id", "created_at")
    `);

    // ===== order_activity_logs =====
    // Buyum tarixi (admin buyum tafsiloti). Buyurtma bo'yicha indeks bor edi,
    // buyum bo'yicha — yo'q.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_order_activity_logs_company_item_created"
        ON "order_activity_logs" ("company_id", "order_item_id", "created_at")
        WHERE "order_item_id" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const indexes = [
      'IDX_order_activity_logs_company_item_created',
      'IDX_payments_company_created',
      'IDX_payments_company_collected_status',
      'IDX_payments_company_status_created',
      'IDX_payments_order',
      'IDX_orders_company_delivery_driver_status',
      'IDX_orders_company_driver_status',
      'IDX_orders_company_customer',
      'IDX_orders_company_created',
      'IDX_orders_company_status',
      'IDX_order_items_company_status',
      'IDX_order_items_order',
    ];
    for (const name of indexes) {
      await queryRunner.query(`DROP INDEX IF EXISTS "public"."${name}"`);
    }
  }
}
