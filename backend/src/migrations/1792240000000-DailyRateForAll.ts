import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Oklad (oylik) OLIB TASHLANDI — hammada kunlik stavka, rahbar faqat
 * QACHON yozilishini tanlaydi: har kuni (`daily_fixed`) yoki faqat ish
 * qilingan kuni (`daily`). To'lov jadvali ham hammaga bitta (korxona
 * sozlamasi) — oklad bilan hafta to'qnashib «Avgust oyligi + ish haqi»,
 * avans qoidalari va oy uzunligi chalkashligini berardi.
 *
 * Oklad rejalar «har kuni» ga aylantiriladi: stavka = oklad ÷ 30
 * (KALENDAR kunlari — stavka har kalendar kuni yoziladi), so'mgacha.
 * Tarif TARIXIGA bugundan yangi qator yoziladi — bugungacha bo'lgan
 * kunlar ESKI oklad bilan qoladi (ishlab topilgan pul o'zgarmaydi,
 * `computeBaseSegments` aralash oyni qo'llaydi). Tarixi yo'q xodimga
 * avval «boshidan beri» (`1970-01-01`) eski qator yoziladi.
 *
 * Kunlik (`daily`) rejalar o'zgarmaydi — ular «ish qilingan kuni».
 */
export class DailyRateForAll1792240000000 implements MigrationInterface {
  name = 'DailyRateForAll1792240000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TEMP TABLE "_oklad_fix" ON COMMIT DROP AS
      SELECT cp.id AS plan_id, cp.company_id, cp.worker_id,
             cp.base_monthly AS old_monthly,
             ROUND(cp.base_monthly / 30) AS new_daily
      FROM "compensation_plans" cp
      WHERE cp.wage_type::text = 'monthly'
    `);

    await queryRunner.query(`
      INSERT INTO "compensation_base_rates"
        ("company_id","worker_id","wage_type","base_monthly","daily_rate","effective_from","note")
      SELECT f.company_id, f.worker_id, 'monthly'::"compensation_plans_wage_type_enum",
             f.old_monthly, 0, DATE '1970-01-01', NULL
      FROM "_oklad_fix" f
      WHERE NOT EXISTS (
        SELECT 1 FROM "compensation_base_rates" b
        WHERE b.company_id = f.company_id AND b.worker_id = f.worker_id
      )
    `);

    await queryRunner.query(`
      INSERT INTO "compensation_base_rates"
        ("company_id","worker_id","wage_type","base_monthly","daily_rate","effective_from","note")
      SELECT f.company_id, f.worker_id, 'daily_fixed'::"compensation_plans_wage_type_enum",
             0, f.new_daily, (now() AT TIME ZONE 'Asia/Tashkent')::date,
             'Oylik kunlik stavkaga aylantirildi (÷ 30)'
      FROM "_oklad_fix" f
      ON CONFLICT ("company_id","worker_id","effective_from") DO UPDATE
        SET "wage_type" = EXCLUDED."wage_type",
            "base_monthly" = EXCLUDED."base_monthly",
            "daily_rate" = EXCLUDED."daily_rate",
            "note" = EXCLUDED."note"
    `);

    await queryRunner.query(`
      UPDATE "compensation_plans" cp
      SET "wage_type" = 'daily_fixed', "base_monthly" = 0, "daily_rate" = f.new_daily
      FROM "_oklad_fix" f
      WHERE cp.id = f.plan_id
    `);

    await queryRunner.query(`
      UPDATE "users" u SET "monthly_salary" = 0
      FROM "_oklad_fix" f WHERE u.id = f.worker_id
    `);

    for (const table of ['compensation_plans', 'compensation_base_rates']) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ALTER COLUMN "wage_type" SET DEFAULT 'daily_fixed'`,
      );
    }
  }

  public async down(): Promise<void> {
    // Qaytarilmaydi: eski okladlar tarif tarixida qoladi.
  }
}
