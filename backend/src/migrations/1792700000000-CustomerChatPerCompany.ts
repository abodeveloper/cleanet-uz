import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mijozlar bilan faqat KORXONA boti ishlaydi; mijoz chati korxona bo'yicha.
 *
 * 1. `customers.telegram_chat_id` bo'yicha cheklov global edi — bitta
 *    Telegram akkaunt butun tizimda faqat BITTA mijoz yozuviga ulana olardi.
 *    A korxona mijozi B korxona botida «akkaunt band» xatosini olardi, B
 *    botidan so'rov yuborsa esa chatga jimgina ulanmasdi. Bir odam bir necha
 *    korxonaning mijozi bo'lishi tabiiy — cheklov endi
 *    `(company_id, telegram_chat_id)`.
 *
 * 2. Platforma boti endi faqat xodimlar uchun. O'z boti YO'Q korxona
 *    mijozlarining chati platforma boti orqali ulangan edi — ularga endi hech
 *    qaysi bot yozmaydi. Chat tozalanadi: aks holda xabar yo'li «Telegram»
 *    deb tanlanib, mijozga hech narsa yetmasdi (SMS zaxirasi ishlamasdi).
 *    Korxona keyin o'z botini ulasa, mijoz u botda bir marta raqamini
 *    ulashadi — bot yoqilganda ham shunday (`clearCustomerTelegramLinks`).
 */
export class CustomerChatPerCompany1792700000000 implements MigrationInterface {
  name = 'CustomerChatPerCompany1792700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "customers" c
         SET "telegram_chat_id" = NULL
        FROM "companies" co
       WHERE co."id" = c."company_id"
         AND c."telegram_chat_id" IS NOT NULL
         AND NOT (
           COALESCE(TRIM(co."telegram_bot_token"), '') <> ''
           AND COALESCE(TRIM(co."telegram_bot_username"), '') <> ''
         )
    `);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_customers_telegram_chat_id"`,
    );
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_customers_company_telegram_chat_id"
        ON "customers" ("company_id", "telegram_chat_id")
        WHERE "telegram_chat_id" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_customers_company_telegram_chat_id"`,
    );
    // Global cheklovga qaytish: bir chat bir necha korxonada ulangan bo'lsa,
    // eng oxirgi yangilangan yozuvdan boshqasi uziladi.
    await queryRunner.query(`
      UPDATE "customers" c
         SET "telegram_chat_id" = NULL
       WHERE c."telegram_chat_id" IS NOT NULL
         AND EXISTS (
           SELECT 1 FROM "customers" o
            WHERE o."telegram_chat_id" = c."telegram_chat_id"
              AND (o."updated_at", o."id") > (c."updated_at", c."id")
         )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_customers_telegram_chat_id"
        ON "customers" ("telegram_chat_id")
        WHERE "telegram_chat_id" IS NOT NULL
    `);
  }
}
