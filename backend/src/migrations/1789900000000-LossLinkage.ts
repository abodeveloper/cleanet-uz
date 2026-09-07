import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yo'qotish yozuvlarini BUYUMGA bog'lash.
 *
 * Mijozga tovon (chiqim) ham, xodim jarimasi (payroll adjustment) ham qaysi
 * buyum uchun ekanini bilmasdi — izohdagi matn bo'lib qolardi. Natijada
 * «yo'qotishlar bizga yiliga qancha turdi?» va «mijozga to'laganimiz bilan
 * xodimdan undirganimiz o'rtasidagi farq qancha?» degan savollarga javob
 * berib bo'lmasdi.
 *
 * Bog'lanish ixtiyoriy (nullable): oddiy chiqim va oddiy jarima buyumga
 * tegishli emas. `ON DELETE SET NULL` — buyum o'chsa moliyaviy yozuv qoladi.
 */
export class LossLinkage1789900000000 implements MigrationInterface {
  name = 'LossLinkage1789900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "expenses"
        ADD COLUMN IF NOT EXISTS "order_item_id" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "payroll_adjustments"
        ADD COLUMN IF NOT EXISTS "order_item_id" uuid
    `);
    // FK nomlari TypeORM konvensiyasi bo'yicha (hash) — o'z nomimizni
    // qo'ysak `migration:generate` har safar farq ko'rsatardi.
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "expenses"
          ADD CONSTRAINT "FK_5a496ea259229a7dbe7dc1fe9a6"
          FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "payroll_adjustments"
          ADD CONSTRAINT "FK_998ad85c3a79c197599dd76cc40"
          FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    // Yo'qotish hisoboti buyum bo'yicha yig'adi — qisman indeks kichik qoladi.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_expenses_order_item"
        ON "expenses" ("order_item_id")
        WHERE "order_item_id" IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_payroll_adjustments_order_item"
        ON "payroll_adjustments" ("order_item_id")
        WHERE "order_item_id" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_payroll_adjustments_order_item"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_expenses_order_item"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payroll_adjustments" DROP COLUMN IF EXISTS "order_item_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" DROP COLUMN IF EXISTS "order_item_id"`,
    );
  }
}
