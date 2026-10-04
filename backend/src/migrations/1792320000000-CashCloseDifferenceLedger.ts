import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kassa farqi daftarga yoziladi: kun yopilganda sanalgan naqd ≠ tizim hisobi
 * bo'lsa `cash_over_short` hisobiga yozuv tushadi. Ilgari farq faqat
 * `cash_close_records.difference` da qolar edi va ertangi kun boshidagi
 * qoldiq yana daftardan olingani uchun o'sha kamomad har kuni qaytadan
 * chiqaverardi.
 * `down()` qiymatlarni O'CHIRMAYDI — mavjud qatorlar o'qilmas bo'lib qolardi.
 */
export class CashCloseDifferenceLedger1792320000000 implements MigrationInterface {
  name = 'CashCloseDifferenceLedger1792320000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_account_enum" ADD VALUE IF NOT EXISTS 'cash_over_short'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_entry_type_enum" ADD VALUE IF NOT EXISTS 'cash_difference'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_ref_type_enum" ADD VALUE IF NOT EXISTS 'cash_close'`,
    );
  }

  public async down(): Promise<void> {
    // Ataylab bo'sh — Postgres enum qiymatini olib tashlash xavfli.
  }
}
