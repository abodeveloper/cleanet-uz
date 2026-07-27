import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ishchi tarifi endi faqat xizmatda saqlanadi. Kompaniya va xodim darajasidagi
 * umumiy birlik tariflari (m²/dona/kg) olib tashlanadi — ular xizmat tarifi bilan
 * ikkilanish va jimgina xato to'lov manbai bo'lgan.
 *
 * Tartib muhim: avval hozirgi tariflar xizmatlarga ko'chiriladi (hisob-kitob
 * raqamlari o'zgarmasligi uchun), keyingina ustunlar o'chiriladi.
 */
export class ServiceOnlyWorkerRates1784704000000 implements MigrationInterface {
  name = 'ServiceOnlyWorkerRates1784704000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1) Eski kompaniya tariflari hali bor bo'lsa — xizmatlarga ko'chirish.
    //    Ba'zi muhitlarda ustunlar allaqachon o'chirilgan (synchronize / qo'lda).
    const cols: { column_name: string }[] = await queryRunner.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'payroll_settings'
        AND column_name = 'washer_per_sqm'
    `);

    if (cols.length > 0) {
      await queryRunner.query(`
        UPDATE "services" s
        SET
          "washer_rate" = CASE
            WHEN s."washer_rate" > 0 THEN s."washer_rate"
            WHEN s."unit_type"::text = 'sq_meter' THEN ps."washer_per_sqm"
            WHEN s."unit_type"::text = 'kg' THEN ps."washer_per_kg"
            ELSE ps."washer_per_piece"
          END,
          "packager_rate" = CASE
            WHEN s."packager_rate" > 0 THEN s."packager_rate"
            WHEN s."unit_type"::text = 'sq_meter' THEN ps."packager_per_sqm"
            WHEN s."unit_type"::text = 'kg' THEN ps."packager_per_kg"
            ELSE ps."packager_per_piece"
          END
        FROM "payroll_settings" ps
        WHERE ps."company_id" = s."company_id"
      `);
    }

    // 2) Xodim rejasida alohida tarif qo'ygan bo'lsa — u ham xizmatlarga ko'chmaydi
    //    (xodim kesimi endi qo'llanmaydi), shuning uchun ustunlar shunchaki tushadi.
    await queryRunner.query(`
      ALTER TABLE "compensation_plans"
        DROP COLUMN IF EXISTS "per_sqm",
        DROP COLUMN IF EXISTS "per_piece",
        DROP COLUMN IF EXISTS "per_kg"
    `);

    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
        DROP COLUMN IF EXISTS "washer_per_sqm",
        DROP COLUMN IF EXISTS "washer_per_piece",
        DROP COLUMN IF EXISTS "washer_per_kg",
        DROP COLUMN IF EXISTS "packager_per_sqm",
        DROP COLUMN IF EXISTS "packager_per_piece",
        DROP COLUMN IF EXISTS "packager_per_kg"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payroll_settings"
        ADD COLUMN IF NOT EXISTS "washer_per_sqm" numeric(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "washer_per_piece" numeric(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "washer_per_kg" numeric(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "packager_per_sqm" numeric(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "packager_per_piece" numeric(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "packager_per_kg" numeric(12,2) NOT NULL DEFAULT 0
    `);

    await queryRunner.query(`
      ALTER TABLE "compensation_plans"
        ADD COLUMN IF NOT EXISTS "per_sqm" numeric(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "per_piece" numeric(12,2) NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "per_kg" numeric(12,2) NOT NULL DEFAULT 0
    `);
  }
}
