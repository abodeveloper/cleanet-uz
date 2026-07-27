import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kassa ochilish qoldig'i (opening balance) + inkassatsiya.
 * - `ledger_account_enum` ga 'bank' (inkassatsiya boradigan hisob).
 * - `ledger_entry_type_enum` ga 'encashment'.
 * - `cash_close_records.opening_balance` — kun boshidagi kassa qoldig'i.
 *
 * PG16: ADD VALUE IF NOT EXISTS tranzaksiyada ishlaydi (yangi qiymat shu
 * tranzaksiyada ishlatilmaydi — faqat qo'shiladi).
 */
export class CashOpeningAndEncashment1784710000000
  implements MigrationInterface
{
  name = 'CashOpeningAndEncashment1784710000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_account_enum" ADD VALUE IF NOT EXISTS 'bank'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_entry_type_enum" ADD VALUE IF NOT EXISTS 'encashment'`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_close_records" ADD COLUMN IF NOT EXISTS "opening_balance" numeric(14,2)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "cash_close_records" DROP COLUMN IF EXISTS "opening_balance"`,
    );
    // Enum qiymatlarini olib tashlash Postgres'da murakkab — qoldiriladi.
  }
}
