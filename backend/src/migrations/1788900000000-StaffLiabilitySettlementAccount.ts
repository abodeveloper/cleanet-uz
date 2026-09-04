import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kechish jarimasi rad etilganda darhol hisobga yoziladi — settlement_method.
 * Qiymat shu migratsiyada ishlatilmaydi (PG: ADD VALUE keyingi tranzaksiyada).
 */
export class StaffLiabilitySettlementAccount1788900000000
  implements MigrationInterface
{
  name = 'StaffLiabilitySettlementAccount1788900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TYPE "public"."staff_liabilities_settlement_method_enum"
        ADD VALUE IF NOT EXISTS 'account'
    `);
  }

  public async down(): Promise<void> {
    // Enum qiymatini olib tashlash Postgres'da murakkab — qoldiriladi.
  }
}
