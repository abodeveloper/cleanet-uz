import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Foydalanilmayotgan korxonalarni tozalash siyosati.
 *
 * Muddati tugagan korxona abadiy «faqat ko'rish» holatida qotib qolardi va
 * platformada cheksiz to'planardi. Endi: tugagandan N kun keyin avtomatik
 * arxivlanadi, arxivda M kun tursa «tozalashga tayyor» ro'yxatiga tushadi.
 * O'chirishning o'zi HECH QACHON avtomatik emas — odam tasdiqlaydi.
 */
export class CompanyRetention1787400000000 implements MigrationInterface {
  name = 'CompanyRetention1787400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "companies"
      ADD COLUMN IF NOT EXISTS "archived_at" TIMESTAMP WITH TIME ZONE
    `);

    // Allaqachon arxivlangan korxonalarda sana noma'lum — hozirdan boshlaymiz,
    // shunda ular tozalash muddatini to'liq o'taydi (erta o'chib ketmaydi).
    await queryRunner.query(`
      UPDATE "companies"
      SET "archived_at" = now()
      WHERE "is_active" = false AND "archived_at" IS NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "auto_archive_days" integer NOT NULL DEFAULT 90
    `);
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      ADD COLUMN IF NOT EXISTS "purge_after_days" integer NOT NULL DEFAULT 365
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "platform_settings"
      DROP COLUMN IF EXISTS "purge_after_days",
      DROP COLUMN IF EXISTS "auto_archive_days"
    `);
    await queryRunner.query(`
      ALTER TABLE "companies" DROP COLUMN IF EXISTS "archived_at"
    `);
  }
}
