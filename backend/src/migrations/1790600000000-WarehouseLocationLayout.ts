import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ombor joylari — korxona sozlaydigan CHIZIQLI sxema (A, B, C …).
 *
 * «Tezkor uchun» belgisi ATAYLAB yo'q: omborda buyum ish tugagach
 * yotadi, u yerda tezlik tushunchasi qolmagan.
 *
 * Bo'sh `{}` = sozlanmagan, ya'ni bugungi xatti-harakat: ombor joyi
 * erkin matn bo'lib qolaveradi. Mavjud yozuvlar tozalanmaydi.
 */
export class WarehouseLocationLayout1790600000000
  implements MigrationInterface
{
  name = 'WarehouseLocationLayout1790600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "warehouse_locations" JSONB NOT NULL DEFAULT '{}'::jsonb
    `);
    // Ombor joyi bo'yicha qidiruv — tanlash oynasidagi «nechta buyum».
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_orders_warehouse_location"
        ON "orders" ("company_id", "warehouse_location")
        WHERE "warehouse_location" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "idx_orders_warehouse_location"`,
    );
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "warehouse_locations"
    `);
  }
}
