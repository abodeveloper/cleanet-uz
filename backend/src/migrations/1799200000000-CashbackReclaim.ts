import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Buyurtma puli qaytarilsa keshbek ham qaytadi. Lotning asl summasi
 * o'zgarmaydi — qancha va qachon qaytarib olingani alohida yoziladi:
 * mijoz «+18 000» ni ham, «−18 000» ni ham tarixda ko'radi.
 */
export class CashbackReclaim1799200000000 implements MigrationInterface {
  name = 'CashbackReclaim1799200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "bonus_lots" ADD COLUMN IF NOT EXISTS "reclaimed" numeric(12,2) NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "bonus_lots" ADD COLUMN IF NOT EXISTS "reclaimed_at" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Eski kod «ishlatilgan = summa − qoldiq» deb sanaydi — summa kamayadi.
    await queryRunner.query(
      `UPDATE "bonus_lots" SET "amount" = "amount" - "reclaimed" WHERE "reclaimed" > 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "bonus_lots" DROP COLUMN IF EXISTS "reclaimed_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "bonus_lots" DROP COLUMN IF EXISTS "reclaimed"`,
    );
  }
}
