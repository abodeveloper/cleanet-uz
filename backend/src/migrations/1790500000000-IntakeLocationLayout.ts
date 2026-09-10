import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sexdagi qabul joyi — korxona sozlaydigan CHIZIQLI sxema (A, B, C …) va
 * ularning «tezkor uchun» belgilari (quritish joylari bilan bir xil model).
 *
 * Bo'sh `{}` = sozlanmagan, ya'ni bugungi xatti-harakat: sexdagi joy erkin
 * matn bo'lib qolaveradi. Mavjud yozuvlar tozalanmaydi.
 */
export class IntakeLocationLayout1790500000000 implements MigrationInterface {
  name = 'IntakeLocationLayout1790500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
        ADD COLUMN IF NOT EXISTS "intake_locations" JSONB NOT NULL DEFAULT '{}'::jsonb
    `);
    // Sexdagi joy bo'yicha qidiruv — tanlash oynasidagi «nechta buyum».
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_orders_intake_location"
        ON "orders" ("company_id", "intake_location")
        WHERE "intake_location" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_orders_intake_location"`);
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "intake_locations"
    `);
  }
}
