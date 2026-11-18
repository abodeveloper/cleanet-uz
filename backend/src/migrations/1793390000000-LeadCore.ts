import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yagona murojaat yadrosi — 1-qadam (2026-11-19, foydalanuvchi bilan
 * kelishilgan: har qiziqqan odam bazada SAQLANADI, bosqichi buyurtmalardan
 * hisoblanadi; har qiziqish — unga bog'langan murojaat).
 *
 * - `customers.name_unknown` — javobsiz qo'ng'iroqdan saqlangan odamning ismi
 *   hali ma'lum emas (ism o'rnida raqam turadi). Buyurtma ochishdan oldin
 *   haqiqiy ism so'raladi.
 * - `customers_source_enum` ga `phone` — odam o'zi qo'ng'iroq qilib kelgan.
 *   Bu migratsiyada qiymat ISHLATILMAYDI: Postgres yangi enum qiymatini uni
 *   qo'shgan tranzaksiyada ishlatishga yo'l qo'ymaydi.
 * - `first_contact_at/by_id` — murojaat bilan birinchi marta GAPLASHILGAN
 *   payt (javob tezligi). Eski qatorlar mavjud izdan to'ldiriladi: yopilgan
 *   natija (`handled_at`) yoki «keyinroq» deb gaplashilgan birinchi urinish.
 *   Javob bermagan urinish gaplashish EMAS.
 * - `defer_reason` — «keyinroq» SABABI (o'ylab ko'radi, narx solishtiradi…);
 *   sotuv qo'ng'iroqlari shu yerga ko'chganda sabab yo'qolmasin.
 * - «Yangi mijozlar» endi BIRINCHI buyurtma bo'yicha sanaladi
 *   (`customer-stage.util`). Kunlik yig'indi (`business_day_stats`)
 *   tozalanadi — yetishmagan kunlar birinchi o'qishda yangi qoida bilan
 *   qayta hisoblanadi, aks holda eski kunlar eski ta'rifda qolardi.
 */
export class LeadCore1793390000000 implements MigrationInterface {
  name = 'LeadCore1793390000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "name_unknown" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."customers_source_enum" ADD VALUE IF NOT EXISTS 'phone'`,
    );
    await queryRunner.query(`
      ALTER TABLE "customer_order_requests"
        ADD COLUMN IF NOT EXISTS "first_contact_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "first_contact_by_id" uuid,
        ADD COLUMN IF NOT EXISTS "defer_reason" character varying(32)
    `);
    await queryRunner.query(`
      UPDATE "customer_order_requests" r SET
        "first_contact_at" = COALESCE(spoke.at, CASE
          WHEN r."status" IN ('converted', 'declined', 'not_order')
          THEN r."handled_at" END),
        "first_contact_by_id" = CASE
          WHEN spoke.at IS NOT NULL THEN spoke.by_id
          WHEN r."status" IN ('converted', 'declined', 'not_order')
          THEN r."handled_by_id" END
      FROM "customer_order_requests" r2
      LEFT JOIN LATERAL (
        SELECT (a->>'at')::timestamptz AS at,
               NULLIF(a->>'byId', '')::uuid AS by_id
          FROM jsonb_array_elements(r2."attempt_log") a
         WHERE a->>'result' = 'callback'
         ORDER BY (a->>'at')::timestamptz
         LIMIT 1
      ) spoke ON true
      WHERE r2."id" = r."id" AND r."first_contact_at" IS NULL
    `);
    await queryRunner.query(`DELETE FROM "business_day_stats"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "customer_order_requests"
        DROP COLUMN IF EXISTS "defer_reason",
        DROP COLUMN IF EXISTS "first_contact_by_id",
        DROP COLUMN IF EXISTS "first_contact_at"
    `);
    await queryRunner.query(
      `ALTER TABLE "customers" DROP COLUMN IF EXISTS "name_unknown"`,
    );
    // `phone` enum qiymati olib tashlanmaydi — mavjud qatorlarni o'qilmas qiladi.
  }
}
