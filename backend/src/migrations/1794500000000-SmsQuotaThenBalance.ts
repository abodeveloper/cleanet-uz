import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tarifdagi tekin SMS tugagach xizmat SMS'i korxona balansidan (2026-12-05,
 * egasining qarori): korxonaga alohida ustama (`NULL` — platformaniki),
 * xizmat SMS'i taxmini uchun bir qism narxi va har SMS kim hisobidan
 * ketgani (`billed`: tekin qism / balans / Cleanet). Deploy'da hech kimning
 * ustamasi o'zgarmaydi — hammasi `NULL`.
 */
export class SmsQuotaThenBalance1794500000000 implements MigrationInterface {
  name = 'SmsQuotaThenBalance1794500000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "sms_markup_pct" int`,
    );
    await q.query(
      `ALTER TABLE "platform_settings" ADD COLUMN IF NOT EXISTS "sms_service_part_price" int NOT NULL DEFAULT 170`,
    );
    await q.query(
      `ALTER TABLE "sms_messages" ADD COLUMN IF NOT EXISTS "billed" varchar(8)`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "sms_messages" DROP COLUMN IF EXISTS "billed"`);
    await q.query(
      `ALTER TABLE "platform_settings" DROP COLUMN IF EXISTS "sms_service_part_price"`,
    );
    await q.query(
      `ALTER TABLE "companies" DROP COLUMN IF EXISTS "sms_markup_pct"`,
    );
  }
}
