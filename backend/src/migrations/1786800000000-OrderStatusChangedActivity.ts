import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Buyurtma darajasidagi holat o'zgarishi uchun yangi faoliyat turi.
 * Ilgari buyurtmaning umumiy holati (`syncOrderStatus`) jimgina o'zgarardi va
 * tarixda hech qanday iz qoldirmasdi.
 */
export class OrderStatusChangedActivity1786800000000
  implements MigrationInterface
{
  name = 'OrderStatusChangedActivity1786800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."order_activity_logs_activity_type_enum"
        ADD VALUE IF NOT EXISTS 'order_status_changed'
    `);
  }

  public async down(): Promise<void> {
    // PostgreSQL enum qiymatini olib tashlashni qo'llab-quvvatlamaydi.
    // Qiymat qolsa zarar yo'q — yangi yozuvlar yozilmaydi.
  }
}
