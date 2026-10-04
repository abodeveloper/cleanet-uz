import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Boshlang'ich qoldiq. Korxona tizimni ishlata boshlaganda kassa, karta va
 * bankda allaqachon pul bo'ladi — uni yozadigan joy yo'q edi: birinchi kun
 * yopishda mavjud pul «ortiqcha» bo'lib chiqar, naqd kirimi hali
 * kiritilmagan kassadan berilgan oylik esa qoldiqni manfiyga tushirardi.
 * `down()` enum qiymatlarini O'CHIRMAYDI.
 */
export class MoneyPlaceOpeningBalance1792380000000 implements MigrationInterface {
  name = 'MoneyPlaceOpeningBalance1792380000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_account_enum" ADD VALUE IF NOT EXISTS 'opening_equity'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_entry_type_enum" ADD VALUE IF NOT EXISTS 'opening'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_ref_type_enum" ADD VALUE IF NOT EXISTS 'money_place'`,
    );
    await queryRunner.query(
      `ALTER TABLE "money_places" ADD COLUMN IF NOT EXISTS "opening_balance" numeric(14,2) NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "money_places" ADD COLUMN IF NOT EXISTS "opening_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "money_places" ADD COLUMN IF NOT EXISTS "opening_by_id" uuid`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "money_places" DROP COLUMN IF EXISTS "opening_by_id"`);
    await queryRunner.query(`ALTER TABLE "money_places" DROP COLUMN IF EXISTS "opening_at"`);
    await queryRunner.query(`ALTER TABLE "money_places" DROP COLUMN IF EXISTS "opening_balance"`);
  }
}
