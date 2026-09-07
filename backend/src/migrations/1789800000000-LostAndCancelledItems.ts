import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Buyum buyurtmadan CHIQIB KETISHI: yo'qolgan (`lost`) yoki bekor qilingan.
 *
 * Ilgari bunday tushuncha yo'q edi va oqibati ikki tomonlama edi:
 *  - buyurtma HECH QACHON yopilmasdi (`syncOrderStatus` har buyumdan
 *    `completed` kutardi), ya'ni bitta gilam yo'qolsa buyurtma abadiy
 *    ochiq qolardi;
 *  - mijoz o'sha buyum uchun ham TO'LARDI (`recalculateOrderTotal` hamma
 *    buyumni qo'shardi).
 *
 * Yo'qolish QAYTARILADI (gilam omborda boshqa joydan chiqib qolishi mumkin),
 * shuning uchun `lost_from_status` saqlanadi — buyum aynan oldingi bosqichiga
 * tiklanadi. Bekor qilishda ham xuddi shu naqsh (`orders` da allaqachon bor).
 */
export class LostAndCancelledItems1789800000000 implements MigrationInterface {
  name = 'LostAndCancelledItems1789800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Buyum holati enum'iga `lost`. Chiziqli oqimga (ORDER_STATUS_FLOW)
    // QO'SHILMAYDI — yo'qolish bosqich emas, oqimdan chiqish.
    await queryRunner.query(`
      ALTER TYPE "public"."order_items_item_status_enum"
        ADD VALUE IF NOT EXISTS 'lost'
    `);
    // Buyurtma holati enum'i buyum enum'idan alohida — u ham bir xil
    // qiymatlar to'plamidan foydalanadi, shuning uchun mos qo'shiladi.
    await queryRunner.query(`
      ALTER TYPE "public"."orders_status_enum"
        ADD VALUE IF NOT EXISTS 'lost'
    `);
  }

  public async down(): Promise<void> {
    // PostgreSQL enum qiymatini olib tashlash xavfli — qoldiriladi
    // (loyihadagi mavjud amaliyot).
  }
}
