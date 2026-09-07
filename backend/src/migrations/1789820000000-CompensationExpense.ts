import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mijozga TOVON — alohida chiqim turi.
 *
 * «Boshqa» ga tashlanmaydi: tovon miqdori korxona uchun sifat ko'rsatkichi
 * va uni hisobotda alohida ko'rish kerak. Xodimdan undirish esa boshqa
 * masala — u `staff_liabilities` (jarima) orqali ketadi.
 */
export class CompensationExpense1789820000000 implements MigrationInterface {
  name = 'CompensationExpense1789820000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."expenses_category_enum"
        ADD VALUE IF NOT EXISTS 'compensation'
    `);
  }

  public async down(): Promise<void> {
    // PostgreSQL enum qiymatini olib tashlash xavfli — qoldiriladi.
  }
}
