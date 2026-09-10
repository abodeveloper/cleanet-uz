import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qadoqlash javoni — korxona sozlaydigan katak to'ri (masalan 3×4 = 12 joy).
 *
 * Bo'sh `{}` = to'r sozlanmagan, ya'ni bugungi xatti-harakat: javon raqami
 * erkin matn bo'lib qolaveradi. Mavjud yozuvlar («2-qator» kabi) hech
 * qayerda tozalanmaydi — ular buyumning haqiqiy joyi.
 *
 * Javon raqamining O'ZI (`order_items.rack_number`) o'zgarmaydi: to'r
 * sozlansa o'sha ustunga `A1` kabi kod yoziladi.
 */
export class PackagingRackGrid1790300000000 implements MigrationInterface {
  name = 'PackagingRackGrid1790300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "packaging_racks" JSONB NOT NULL DEFAULT '{}'::jsonb
    `);
    // Javon bo'yicha qidiruv — tanlash oynasidagi «nechta buyum turibdi».
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_order_items_rack"
        ON "order_items" ("company_id", "rack_number")
        WHERE "rack_number" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_order_items_rack"`);
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "packaging_racks"
    `);
  }
}
