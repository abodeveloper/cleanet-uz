import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Buyum birlik narxini muzlatish (mavjud yozuvlar uchun).
 *
 * `order_items.unit_price` ilgari faqat operator qo'lda narx kiritganda
 * yozilardi. Bo'sh qolganda buyum HAR qayta hisoblashda joriy prayslistdan
 * baholanardi — ya'ni xizmat narxi ko'tarilsa hali yopilmagan eski buyurtma
 * ham qimmatlashardi va mijoz bilan nizoda «qanday narx aytilgan edi» degan
 * savolga bazada javob qolmasdi.
 *
 * Endi narx buyurtma qabulida muzlatiladi (`OrdersService.create`). Bu
 * migratsiya esa ALLAQACHON ochiq turgan buyurtmalarni bir marta muzlatadi.
 *
 * YOPILGAN va BEKOR QILINGAN buyurtmalarga ATAYLAB tegilmaydi: ular qayta
 * hisoblanmaydi (summasi allaqachon yozuvda turibdi), joriy narxni ularga
 * yozish esa «o'shanda shu narx edi» degan yolg'on dalil yaratardi.
 * Ularda narx null bo'lib qolgani — to'g'ri: tarix yo'q edi, uni o'ylab
 * topmaymiz.
 */
export class FreezeItemUnitPrice1789600000000 implements MigrationInterface {
  name = 'FreezeItemUnitPrice1789600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const result = await queryRunner.query(`
      UPDATE order_items i
      SET unit_price = s.price_per_unit
      FROM services s, orders o
      WHERE s.id = i.service_id
        AND o.id = i.order_id
        AND i.unit_price IS NULL
        AND o.status NOT IN ('completed', 'cancelled')
      RETURNING i.id
    `);
    const count = Array.isArray(result?.[0]) ? result[0].length : 0;
    console.log(`Narx muzlatildi: ${count} ta buyum`);
  }

  public async down(): Promise<void> {
    // Orqaga qaytarilmaydi: qaysi narx qo'lda kiritilgani, qaysi biri shu
    // migratsiyada yozilgani farqlanmaydi — null ga qaytarish operator
    // kiritgan haqiqiy narxlarni ham o'chirib yuborardi.
  }
}
