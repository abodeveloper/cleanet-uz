import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Maosh TURI endi ROLGA bog'liq (`common/settings/role-pay.ts` → `wageTypes`):
 *
 * | Rol | Ruxsat |
 * |---|---|
 * | yuvuvchi, qadoqlovchi, joyida yuvuvchi, haydovchi | kunlik, faqat ish |
 * | operator | oylik, faqat ish |
 * | menejer | oylik, faqat ish (nazorat «ish kuni» bo'lib qayd etilmaydi) |
 * | kassir, rahbar | faqat oylik |
 *
 * Nega: sex va maydon xodimi ishlagan KUNI uchun haq oladi (kunlik haq ish
 * qayd etilgan kunga yoziladi), kassir va rahbarda esa «ish kuni» belgisi
 * yo'q — ularning kunligi har kalendar kun uchun to'lanardi, ya'ni
 * yashirin oylik edi.
 *
 * Mavjud rejalar AYLANTIRILADI, summa yo'qolmaydi (26 ish kuni, mingga
 * yaxlitlab — `WORK_DAYS_PER_MONTH`):
 *   oylik → kunlik: kunlik = oylik / 26
 *   kunlik → oylik: oylik = kunlik × 26
 *   faqat ish → oylik (kassir/rahbar): 0 — ularda ish haqi yo'q edi.
 *
 * Tarif TARIXIGA bugungi kundan yangi qator yoziladi, ya'ni bugungacha
 * bo'lgan kunlar ESKI tur bilan hisoblanadi (ishlab bo'lingan pul
 * o'zgarmaydi). Tarixi yo'q xodimga avval «boshidan beri» (`1970-01-01`)
 * qatori eski qiymat bilan yoziladi — `recordBaseRateChange` bilan bir
 * xil qoida.
 */
export class WageTypeByRole1792210000000 implements MigrationInterface {
  name = 'WageTypeByRole1792210000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TEMP TABLE "_wage_fix" ON COMMIT DROP AS
      SELECT cp.id AS plan_id, cp.company_id, cp.worker_id,
             cp.wage_type::text AS old_wage,
             cp.base_monthly AS old_monthly, cp.daily_rate AS old_daily,
             CASE
               WHEN u.role IN ('washer','packager','on_site_washer','driver')
                 THEN 'daily'
               ELSE 'monthly'
             END AS new_wage,
             CASE
               WHEN u.role IN ('washer','packager','on_site_washer','driver')
                 THEN 0
               WHEN cp.wage_type::text = 'daily'
                 THEN ROUND(cp.daily_rate * 26 / 1000) * 1000
               ELSE 0
             END AS new_monthly,
             CASE
               WHEN u.role IN ('washer','packager','on_site_washer','driver')
                 THEN ROUND(cp.base_monthly / 26 / 1000) * 1000
               ELSE 0
             END AS new_daily
      FROM "compensation_plans" cp
      JOIN "users" u ON u.id = cp.worker_id
      WHERE (u.role IN ('washer','packager','on_site_washer','driver')
               AND cp.wage_type::text = 'monthly')
         OR (u.role IN ('operator','manager') AND cp.wage_type::text = 'daily')
         OR (u.role NOT IN ('washer','packager','on_site_washer','driver','operator','manager')
               AND cp.wage_type::text IN ('daily','none'))
    `);

    // 1) Tarixi yo'q xodim — «boshidan beri» ESKI qiymat bilan.
    await queryRunner.query(`
      INSERT INTO "compensation_base_rates"
        ("company_id","worker_id","wage_type","base_monthly","daily_rate","effective_from","note")
      SELECT f.company_id, f.worker_id, f.old_wage::"compensation_plans_wage_type_enum",
             f.old_monthly, f.old_daily, DATE '1970-01-01', NULL
      FROM "_wage_fix" f
      WHERE NOT EXISTS (
        SELECT 1 FROM "compensation_base_rates" b
        WHERE b.company_id = f.company_id AND b.worker_id = f.worker_id
      )
    `);

    // 2) Bugundan — yangi tur (bugungacha bo'lgan kunlar eski turda qoladi).
    await queryRunner.query(`
      INSERT INTO "compensation_base_rates"
        ("company_id","worker_id","wage_type","base_monthly","daily_rate","effective_from","note")
      SELECT f.company_id, f.worker_id, f.new_wage::"compensation_plans_wage_type_enum",
             f.new_monthly, f.new_daily,
             (now() AT TIME ZONE 'Asia/Tashkent')::date,
             'Maosh turi lavozimga moslandi'
      FROM "_wage_fix" f
      ON CONFLICT ("company_id","worker_id","effective_from") DO UPDATE
        SET "wage_type" = EXCLUDED."wage_type",
            "base_monthly" = EXCLUDED."base_monthly",
            "daily_rate" = EXCLUDED."daily_rate",
            "note" = EXCLUDED."note"
    `);

    // 3) Joriy reja. Kassir/rahbarda «faqat ish» ish tariflarini yoqib
    //    turardi — oylikka o'tgach ular hisoblanmaydi.
    await queryRunner.query(`
      UPDATE "compensation_plans" cp
      SET "wage_type" = f.new_wage::"compensation_plans_wage_type_enum",
          "base_monthly" = f.new_monthly,
          "daily_rate" = f.new_daily,
          "work_rates_enabled" = CASE
            WHEN f.new_wage = 'monthly' AND f.old_wage = 'none'
              AND u.role NOT IN ('operator') THEN false
            ELSE cp.work_rates_enabled
          END
      FROM "_wage_fix" f
      JOIN "users" u ON u.id = f.worker_id
      WHERE cp.id = f.plan_id
    `);

    // 4) `users.monthly_salary` — faqat oylikda (`updateCompensationPlan`
    //    bilan bir xil sinxron).
    await queryRunner.query(`
      UPDATE "users" u
      SET "monthly_salary" = CASE WHEN f.new_wage = 'monthly' THEN f.new_monthly ELSE 0 END
      FROM "_wage_fix" f
      WHERE u.id = f.worker_id
    `);
  }

  public async down(): Promise<void> {
    // Qaytarilmaydi: eski qiymatlar tarif tarixida (`compensation_base_rates`)
    // qoladi va bugungacha bo'lgan kunlar o'sha bilan hisoblanadi.
  }
}
