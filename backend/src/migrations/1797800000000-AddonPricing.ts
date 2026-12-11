import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qo'shimcha ishlar hisobi: yuvish narxining ichida yoki alohida qator —
 * korxona tanlaydi, buyurtma ochilganda unga muzlatiladi. NULL — «ichida»
 * (eski xatti-harakat), shuning uchun eski qatorlar ko'chirilmaydi.
 * `addons_amount` — ishlar puli (foizli chegirma va xodim foizi bazasi uchun).
 */
export class AddonPricing1797800000000 implements MigrationInterface {
  name = 'AddonPricing1797800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "addon_pricing" jsonb`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "addon_pricing" jsonb,
        ADD COLUMN IF NOT EXISTS "addons_amount" numeric(12,2) NOT NULL DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders"
        DROP COLUMN IF EXISTS "addons_amount",
        DROP COLUMN IF EXISTS "addon_pricing"`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "addon_pricing"`,
    );
  }
}
