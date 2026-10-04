import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Naqd to'lov qaysi kassaga tushgani — to'lovning O'ZIDA. Ilgari kassa
 * faqat daftar qatorida turardi va daftar qayta qurilganda xodimning
 * hozirgi rolidan qaytadan aniqlanardi: kassir boshqa rolga o'tsa, eski
 * tushumlari boshqa kassaga ko'chib, yopilgan kunlar mos kelmay qolardi.
 * Mavjud to'lovlar hozirgi daftar qatoridan to'ldiriladi.
 */
export class PaymentCashPlace1792390000000 implements MigrationInterface {
  name = 'PaymentCashPlace1792390000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "cash_place_id" uuid`,
    );
    await queryRunner.query(`
      UPDATE "payments" p
         SET "cash_place_id" = src.place_id
        FROM (
          SELECT DISTINCT ON (l.ref_id) l.ref_id, l.place_id
            FROM "ledger_entries" l
           WHERE l.ref_type = 'payment'
             AND l.account = 'cash'
             AND l.place_id IS NOT NULL
           ORDER BY l.ref_id, l.created_at ASC
        ) src
       WHERE src.ref_id = p.id
         AND p."cash_place_id" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "payments" DROP COLUMN IF EXISTS "cash_place_id"`);
  }
}
