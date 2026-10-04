import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sex ishi (yuvuvchi, qadoqlovchi, joyida yuvuvchi) — «NARX ULUSHI»
 * (foiz) modeli olib tashlanadi, faqat BIRLIK tarifi (m²/dona/kg) qoladi.
 *
 * Nega: foizda xodim haqi buyurtma narxiga bog'liq edi — operator mijozga
 * chegirma bersa yuvuvchi ham kam olardi, xizmat narxi o'zgarsa esa ish
 * haqi tarif o'zgarishi tizimini (sana, kimga, xabar) chetlab o'zgarardi.
 *
 * Foizda ishlayotganlar BUGUNGI haqini yo'qotmasin — foiz birlik tarifiga
 * AYLANTIRILADI: tarif = xizmatning birlik narxi × foiz / 100
 * (11 000 so'm/m² × 20% = 2 200 so'm/m²). Farqi faqat shuki, chegirma
 * endi xodimning haqiga ta'sir qilmaydi.
 *
 * TARTIB muhim: shaxsiy reja (`inherit_rates = false`) o'z modeli yo'q
 * bo'lsa KORXONA modelini ishlatadi, shuning uchun avval rejalar, keyin
 * korxona sozlamasi o'zgartiriladi.
 *
 * Haydovchi va operator foizlari TEGILMAYDI — ular buyurtma qiymatidan
 * ulush, boshqa tushuncha. Foiz bilan yozilgan ESKI ish yozuvlari
 * (`order_item_work_logs.percent`) ham tegilmaydi: ular o'z foizi bilan
 * hisoblanaveradi, o'tgan oylarning puli o'zgarmaydi. Ustunlar tarix
 * uchun QOLADI.
 */
export class DropPercentPayModel1792200000000 implements MigrationInterface {
  name = 'DropPercentPayModel1792200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1) Shaxsiy foizli rejalar → har bir faol xizmatga shaxsiy tarif.
    //    Menejer (yuvish + qadoqlash) shaxsiy foizni faqat YUVISH tomonida
    //    ishlatardi — qadoqlashi korxona tarifidan (2-qadamda).
    await queryRunner.query(`
      UPDATE "compensation_plans" cp
      SET "service_rate_overrides" = sub.overrides,
          "pay_model" = NULL,
          "percent" = 0
      FROM (
        SELECT cp2.id,
               COALESCE(
                 jsonb_agg(
                   jsonb_build_object(
                     'serviceId', s.id,
                     'rate', ROUND(COALESCE(s.price_per_unit, 0) * COALESCE(cp2.percent, 0) / 100, 2),
                     'side', CASE u.role
                               WHEN 'packager' THEN 'pack'
                               WHEN 'on_site_washer' THEN 'on_site'
                               ELSE 'wash'
                             END
                   )
                 ) FILTER (WHERE s.id IS NOT NULL),
                 '[]'::jsonb
               ) AS overrides
        FROM "compensation_plans" cp2
        JOIN "users" u ON u.id = cp2.worker_id
        LEFT JOIN "payroll_settings" ps ON ps.company_id = cp2.company_id
        LEFT JOIN "services" s ON s.company_id = cp2.company_id AND s.is_active = true
        WHERE cp2.inherit_rates = false
          AND COALESCE(cp2.pay_model::text, ps.pay_model::text) = 'percent'
          AND u.role IN ('washer', 'packager', 'on_site_washer', 'manager')
        GROUP BY cp2.id
      ) sub
      WHERE cp.id = sub.id
    `);

    // 2) Korxona foizi → xizmatlardagi birlik tariflari.
    await queryRunner.query(`
      UPDATE "services" s
      SET "washer_rate" = ROUND(COALESCE(s.price_per_unit, 0) * COALESCE(ps.washer_percent, 0) / 100, 2),
          "packager_rate" = ROUND(COALESCE(s.price_per_unit, 0) * COALESCE(ps.packager_percent, 0) / 100, 2),
          "on_site_washer_rate" = ROUND(COALESCE(s.price_per_unit, 0) * COALESCE(ps.on_site_washer_percent, 0) / 100, 2)
      FROM "payroll_settings" ps
      WHERE ps.company_id = s.company_id
        AND ps.pay_model::text = 'percent'
    `);
    await queryRunner.query(`
      UPDATE "payroll_settings" SET "pay_model" = 'per_unit' WHERE "pay_model"::text = 'percent'
    `);

    // 3) Qolgan rejalarda eski model belgisi tozalanadi (endi o'qilmaydi).
    await queryRunner.query(`
      UPDATE "compensation_plans" SET "pay_model" = NULL WHERE "pay_model" IS NOT NULL
    `);
  }

  public async down(): Promise<void> {
    // Qaytarib bo'lmaydi: foiz → tarif aylantirilgan, asl foiz tarif
    // o'zgarishlari tarixida (`pay_rate_changes`) va audit jurnalida qoladi.
  }
}
