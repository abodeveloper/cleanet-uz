import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Click → bank tushumi. Click merchant hisobi pul joyi bo'ladi (`click`),
 * Click ushlagan komissiya esa alohida chiqim turi (`bank_fee`).
 *
 * Ilgari onlayn to'lovlar daftardagi «Click» hisobiga tushar, lekin
 * u yerdan bankka o'tgani hech qayerda yozilmasdi: qoldiq cheksiz o'sib
 * borar, komissiya esa xarajat sifatida umuman ko'rinmasdi.
 * `down()` qiymatlarni O'CHIRMAYDI.
 */
export class ClickSettlement1792370000000 implements MigrationInterface {
  name = 'ClickSettlement1792370000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."money_place_kind_enum" ADD VALUE IF NOT EXISTS 'click'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."expenses_category_enum" ADD VALUE IF NOT EXISTS 'bank_fee'`,
    );
  }

  public async down(): Promise<void> {
    // Ataylab bo'sh — Postgres enum qiymatini olib tashlash xavfli.
  }
}
