import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sexdan berishda «topilmadi» — yangi yo'qotish ishi turi.
 *
 * Enum qiymati qo'shilmasa ish ochish INSERT bosqichida yiqiladi
 * (`DB_SYNCHRONIZE=true` da sezilmaydi, production'da esa amal ortga
 * qaytadi).
 */
export class LossCaseMissingAtDispatch1791000000000
  implements MigrationInterface
{
  name = 'LossCaseMissingAtDispatch1791000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."order_item_loss_cases_kind_enum"
        ADD VALUE IF NOT EXISTS 'missing_at_dispatch'
    `);
  }

  public async down(): Promise<void> {
    // Postgres enum qiymatini olib tashlash mavjud qatorlarni o'qilmas
    // qilib qo'yadi — ataylab qoldiriladi.
  }
}
