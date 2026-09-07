import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bir martalik ma'lumot to'ldirishlari (backfill).
 *
 * Bular ilgari `OrdersService.onModuleInit()` ichida turardi va ilova HAR
 * ishga tushganda qayta bajarilardi:
 *  - har restartda butun `orders` / `order_items` jadvallari bo'ylab og'ir
 *    UPDATE/INSERT ishlardi (tenant filtri ham, batching ham yo'q);
 *  - birinchi qadam barcha `out_for_delivery` buyurtmalarni buyumlari bilan
 *    xotiraga yuklardi;
 *  - bir nechta nusxa (instance) ko'tarilsa hammasi bir vaqtda yozardi.
 *
 * Sxema o'zgarishlari kabi ma'lumot tuzatishi ham migratsiyada bo'lishi kerak:
 * bir marta, nazorat ostida, `migrations` jadvalida izi bilan.
 *
 * Hammasi idempotent (NOT EXISTS / IS NULL shartlari), shuning uchun avval
 * ilova ishga tushganda allaqachon bajarilgan bo'lsa ham xavfsiz.
 */
export class LegacyDataBackfills1789500000000 implements MigrationInterface {
  name = 'LegacyDataBackfills1789500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1) Barcha buyumi COMPLETED bo'lgan, lekin OUT_FOR_DELIVERY da qotib
    //    qolgan buyurtmalar. Endi `syncOrderStatus` buni o'zi hal qiladi —
    //    bu faqat eski yozuvlarni tuzatadi.
    await queryRunner.query(`
      UPDATE orders o
      SET status = 'completed',
          completed_at = now(),
          delivered_at = now()
      WHERE o.status = 'out_for_delivery'
        AND EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id)
        AND NOT EXISTS (
          SELECT 1 FROM order_items i
          WHERE i.order_id = o.id AND i.item_status <> 'completed'
        )
    `);

    // 2) Yopilgan buyurtmalarda delivered_at null qolganlar (to'lov bilan
    //    yetkazish oqimi avval bu maydonni yozmas edi).
    await queryRunner.query(`
      UPDATE orders o
      SET delivered_at = COALESCE(
        o.completed_at,
        (
          SELECT MAX(a.created_at)
          FROM order_activity_logs a
          WHERE a.order_id = o.id
            AND a.activity_type IN (
              'payment_collected_by_driver',
              'order_closed',
              'delivery_completed'
            )
        ),
        o.updated_at
      )
      WHERE o.status = 'completed'
        AND o.delivered_at IS NULL
    `);

    // 3) ...va teskarisi: completed_at null qolganlar.
    await queryRunner.query(`
      UPDATE orders
      SET completed_at = COALESCE(completed_at, delivered_at, updated_at)
      WHERE status = 'completed'
        AND completed_at IS NULL
    `);

    // 4) Eski `worker_id` bor buyumlar uchun asosiy yuvuvchi qatori.
    await queryRunner.query(`
      INSERT INTO order_item_washers (company_id, order_item_id, worker_id, share, is_lead, approved)
      SELECT i.company_id, i.id, i.worker_id, 1, true, true
      FROM order_items i
      WHERE i.worker_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM order_item_washers w
          WHERE w.order_item_id = i.id AND w.worker_id = i.worker_id
        )
    `);

    // 5) Eski `packager_id` bor buyumlar uchun asosiy qadoqlovchi qatori.
    await queryRunner.query(`
      INSERT INTO order_item_packagers (company_id, order_item_id, worker_id, share, is_lead, approved)
      SELECT i.company_id, i.id, i.packager_id, 1, true, true
      FROM order_items i
      WHERE i.packager_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM order_item_packagers p
          WHERE p.order_item_id = i.id AND p.worker_id = i.packager_id
        )
    `);

    // 6) Bajarilgan ish jurnali — allaqachon yuvilgan buyumlar uchun COUNTED
    //    yozuvlar (yangi imkoniyatdan oldingi ishlar «Bajarilgan»da qolsin).
    //    unit_rate — joriy xizmat tarifi (tarix yo'q; yangi yozuvlar
    //    yakunlashda muzlatiladi).
    await queryRunner.query(`
      INSERT INTO order_item_work_logs
        (company_id, order_item_id, order_id, worker_id, role, share, status,
         completed_at, unit_rate)
      SELECT w.company_id, w.order_item_id, i.order_id, w.worker_id, 'washer',
             w.share, 'counted', COALESCE(i.washed_at, i.updated_at),
             s.washer_rate
      FROM order_item_washers w
      JOIN order_items i ON i.id = w.order_item_id
      JOIN services s ON s.id = i.service_id
      WHERE w.approved = true
        AND i.washed_at IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM order_item_work_logs l
          WHERE l.order_item_id = w.order_item_id
            AND l.worker_id = w.worker_id
            AND l.role = 'washer'
        )
    `);

    // 7) Xuddi shu — qadoqlovchilar uchun.
    await queryRunner.query(`
      INSERT INTO order_item_work_logs
        (company_id, order_item_id, order_id, worker_id, role, share, status,
         completed_at, unit_rate)
      SELECT p.company_id, p.order_item_id, i.order_id, p.worker_id, 'packager',
             p.share, 'counted', COALESCE(i.packaged_at, i.updated_at),
             s.packager_rate
      FROM order_item_packagers p
      JOIN order_items i ON i.id = p.order_item_id
      JOIN services s ON s.id = i.service_id
      WHERE p.approved = true
        AND i.packaged_at IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM order_item_work_logs l
          WHERE l.order_item_id = p.order_item_id
            AND l.worker_id = p.worker_id
            AND l.role = 'packager'
        )
    `);
  }

  public async down(): Promise<void> {
    // Ma'lumot tuzatishi — orqaga qaytarilmaydi. Qaysi qator tuzatilgani,
    // qaysi biri allaqachon to'g'ri bo'lgani farqlanmaydi, shuning uchun
    // "bekor qilish" haqiqiy ma'lumotni yo'q qilib qo'yardi.
  }
}
