import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * JOYIDA YUVISHDA BUYURTMA TURI HAM, SHOSHILINCH HAM YO'Q.
 *
 * `orders.order_type` (standart / tezkor) mijoz bilan tuzilgan MUDDAT
 * shartnomasi: buyum sexga olib ketiladi va necha kunda qaytariladi. Joyida
 * yuvishda esa buyum hech qayerga ketmaydi — yuvuvchi mijoz manziliga
 * boradi, ish o'sha kuni boshlanib o'sha kuni tugaydi. «3 kunda yoki 1
 * kunda» degan tanlov u yerda mavjud emas.
 *
 * Ustun NOT NULL bo'lgani uchun bunday buyurtmalarga soxta `standard`
 * yozilib kelgan edi va bu ma'lumotni ifloslantirardi: «Tezkor» tez-filtri,
 * navbat tartibi va hisobotlardagi tur kesimi joyida yuvishni ham sex
 * buyurtmasidek sanardi. Endi u yerda NULL — «tur tushunchasi yo'q».
 *
 * Va'da muddati ham shu bilan tozalanadi: joyida yuvishda `promised_at`
 * AYNAN `on_site_scheduled_at` (tashrif vaqti) bo'ladi va qo'lda
 * kiritilmaydi. Eski yozuvlarda operator qabul formasidagi ochiq qolgan
 * «Va'da muddati» maydonini to'ldirib, `promise_manual = true` qilib
 * qo'ygan bo'lishi mumkin — bunda tashrif ko'chirilsa ham muddat eski
 * sanada qotib qolardi.
 */
export class OnSiteNoTypeOrUrgency1790000000000 implements MigrationInterface {
  name = 'OnSiteNoTypeOrUrgency1790000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders" ALTER COLUMN "order_type" DROP NOT NULL
    `);

    await queryRunner.query(`
      UPDATE "orders"
      SET "order_type" = NULL
      WHERE "fulfillment_mode" = 'on_site' AND "order_type" IS NOT NULL
    `);

    // Muddat — tashrif vaqtining ko'zgusi. Tashrif rejalashtirilmagan bo'lsa
    // muddat ham yo'q (soxta sana mijozga berilmagan va'da bo'lardi).
    await queryRunner.query(`
      UPDATE "orders"
      SET "promised_at" = "on_site_scheduled_at",
          "promise_manual" = false
      WHERE "fulfillment_mode" = 'on_site'
        AND ("promised_at" IS DISTINCT FROM "on_site_scheduled_at"
             OR "promise_manual")
    `);

    // Shoshilinch — NAVBATDAGI o'rin. Joyida yuvishda navbat yo'q, tashrif
    // jadvali bor: «tezroq bo'lsin» degani tashrif vaqtini oldinga surish.
    // Bayroq qolib ketsa hech narsani harakatga keltirmaydigan ikkinchi
    // «ustuvorlik» tushunchasi bo'lib osilib turardi.
    await queryRunner.query(`
      UPDATE "orders"
      SET "is_urgent" = false,
          "urgent_reason" = NULL,
          "urgent_marked_at" = NULL,
          "urgent_marked_by_id" = NULL
      WHERE "fulfillment_mode" = 'on_site' AND "is_urgent"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Turni tiklab bo'lmaydi (u hech qachon mavjud bo'lmagan) — ustunni
    // yana NOT NULL qilish uchun standart qiymat qo'yiladi.
    await queryRunner.query(`
      UPDATE "orders" SET "order_type" = 'standard' WHERE "order_type" IS NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "orders" ALTER COLUMN "order_type" SET NOT NULL
    `);
  }
}
