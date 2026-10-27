import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Maydon xodimi (haydovchi, joyida yuvuvchi) eshikda qo'ygan xarita nuqtasi —
 * TASDIQLANMAGAN. Tashrif tekshiruvi aynan shu nuqta bilan solishtirilardi,
 * ya'ni haydovchi o'zi turgan joyni qo'yib, dalilni o'zi yaratardi. Ustun
 * to'ldirilgan bo'lsa nuqta navigatsiyada ishlaydi, lekin dalil emas;
 * operator tasdiqlasa yoki o'zi saqlasa — tozalanadi. Mavjud nuqtalar
 * tegilmaydi (kim qo'ygani noma'lum — tasdiqlangan hisoblanadi).
 */
export class UnverifiedFieldPins1792950000000 implements MigrationInterface {
  name = 'UnverifiedFieldPins1792950000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "service_pin_unverified_by_id" uuid NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "customers"
        ADD COLUMN IF NOT EXISTS "location_unverified_by_id" uuid NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customers" DROP COLUMN IF EXISTS "location_unverified_by_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "service_pin_unverified_by_id"`,
    );
  }
}
