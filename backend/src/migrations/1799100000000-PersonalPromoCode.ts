import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Shaxsiy promokod: sovg'a chegirmasi mijozga KOD bilan beriladi
 * (`customer_gifts.code`) — o'zi qo'llanmaydi, mijoz xohlagan buyurtmasida
 * yozadi. «Muddatsiz» sovg'a — `expires_at` bo'sh.
 */
export class PersonalPromoCode1799100000000 implements MigrationInterface {
  name = 'PersonalPromoCode1799100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customer_gifts" ADD COLUMN IF NOT EXISTS "code" character varying(32)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_customer_gifts_company_code" ON "customer_gifts" ("company_id", "code") WHERE "code" IS NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_gifts" ALTER COLUMN "expires_at" DROP NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Eski kod muddatsiz sovg'ani o'qiy olmaydi — uzoq sana qo'yiladi.
    await queryRunner.query(
      `UPDATE "customer_gifts" SET "expires_at" = now() + interval '10 years' WHERE "expires_at" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_gifts" ALTER COLUMN "expires_at" SET NOT NULL`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_customer_gifts_company_code"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_gifts" DROP COLUMN IF EXISTS "code"`,
    );
  }
}
