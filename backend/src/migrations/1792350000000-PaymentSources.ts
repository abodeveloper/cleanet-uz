import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Oylik va chiqim QAYERDAN berilgani + bank kartalari.
 *
 * Ilgari xodimga berilgan har pul daftarda kassadan chiqqan NAQD bo'lib
 * yozilardi: kartaga o'tkazilgan oylik ham kassadan chiqqandek ko'rinib,
 * kechqurun kassada yolg'on kamomad chiqarardi.
 *
 * Kassirning kassasi bitta bo'ladi, karta esa bir odamda bir nechta —
 * shuning uchun egasi bo'yicha unikallik faqat kassaga qoldiriladi.
 */
export class PaymentSources1792350000000 implements MigrationInterface {
  name = 'PaymentSources1792350000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."ledger_account_enum" ADD VALUE IF NOT EXISTS 'card'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."money_place_kind_enum" ADD VALUE IF NOT EXISTS 'card'`,
    );
    await queryRunner.query(
      `ALTER TABLE "money_places" ADD COLUMN IF NOT EXISTS "name" character varying(80)`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_money_places_user"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_money_places_user" ON "money_places" ("company_id", "user_id") WHERE "user_id" IS NOT NULL AND "kind" = 'cash_drawer'`,
    );
    await queryRunner.query(
      `ALTER TABLE "employee_payments" ADD COLUMN IF NOT EXISTS "source_place_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "source_place_id" uuid`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "expenses" DROP COLUMN IF EXISTS "source_place_id"`);
    await queryRunner.query(`ALTER TABLE "employee_payments" DROP COLUMN IF EXISTS "source_place_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_money_places_user"`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_money_places_user" ON "money_places" ("company_id", "user_id") WHERE "user_id" IS NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "money_places" DROP COLUMN IF EXISTS "name"`);
    // Enum qiymatlari ataylab o'chirilmaydi.
  }
}
