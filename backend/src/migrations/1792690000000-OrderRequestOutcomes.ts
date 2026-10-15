import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * «Botdan so'rovlar» — qo'ng'iroq NATIJASI oqimi.
 *
 * Avval bitta «Rad etish» tugmasi besh xil vaziyatni aralashtirardi (javob
 * bermadi, keyin qo'ng'iroq qilish, voz kechdi, soxta, hududdan tashqarida)
 * va mijozga hech narsa aytilmasdi. Endi:
 * - urinishlar va ularning tarixi (`attempts`, `attempt_log`);
 * - «hozir kim qo'ng'iroq qilyapti» (`calling_by_id`, `calling_at`);
 * - qayta qo'ng'iroq vaqti (`callback_at`);
 * - voz kechish sababi kodi (`decline_reason`);
 * - soxta so'rovda Telegram akkauntni to'sish (`chat_id`, `blocked_until`);
 * - mijoz yozuvi o'chirilsa ham so'rov tarixda qoladi: ism/raqam nusxasi va
 *   `customer_id` → ON DELETE SET NULL (soxta so'rov bilan yaratilgan
 *   mijoz tozalanadi).
 * Eski `rejected` holati endi `declined`.
 */
export class OrderRequestOutcomes1792690000000 implements MigrationInterface {
  name = 'OrderRequestOutcomes1792690000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const t = '"customer_order_requests"';
    for (const col of [
      `"chat_id" character varying(64)`,
      `"customer_name" character varying(255)`,
      `"customer_phone" character varying(32)`,
      `"attempts" integer NOT NULL DEFAULT 0`,
      `"attempt_log" jsonb NOT NULL DEFAULT '[]'::jsonb`,
      `"calling_by_id" uuid`,
      `"calling_at" TIMESTAMP WITH TIME ZONE`,
      `"callback_at" TIMESTAMP WITH TIME ZONE`,
      `"decline_reason" character varying(32)`,
      `"blocked_until" TIMESTAMP WITH TIME ZONE`,
    ]) {
      await queryRunner.query(
        `ALTER TABLE ${t} ADD COLUMN IF NOT EXISTS ${col}`,
      );
    }
    await queryRunner.query(`
      UPDATE ${t} r
         SET "customer_name" = c."full_name",
             "customer_phone" = c."phone_number",
             "chat_id" = c."telegram_chat_id"
        FROM "customers" c
       WHERE c."id" = r."customer_id"
    `);
    await queryRunner.query(
      `UPDATE ${t} SET "status" = 'declined' WHERE "status" = 'rejected'`,
    );

    await queryRunner.query(
      `ALTER TABLE ${t} ALTER COLUMN "customer_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE ${t} DROP CONSTRAINT IF EXISTS "FK_customer_order_requests_customer"`,
    );
    await queryRunner.query(`
      ALTER TABLE ${t} ADD CONSTRAINT "FK_customer_order_requests_customer"
        FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL
    `);
    await queryRunner.query(`
      ALTER TABLE ${t} ADD CONSTRAINT "FK_customer_order_requests_calling_by"
        FOREIGN KEY ("calling_by_id") REFERENCES "users"("id") ON DELETE SET NULL
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_order_requests_block" ON ${t} ("company_id", "chat_id", "blocked_until")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const t = '"customer_order_requests"';
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_order_requests_block"`);
    await queryRunner.query(
      `ALTER TABLE ${t} DROP CONSTRAINT IF EXISTS "FK_customer_order_requests_calling_by"`,
    );
    await queryRunner.query(
      `UPDATE ${t} SET "status" = 'rejected' WHERE "status" IN ('declined', 'fake', 'unreachable')`,
    );
    for (const col of [
      'blocked_until',
      'decline_reason',
      'callback_at',
      'calling_at',
      'calling_by_id',
      'attempt_log',
      'attempts',
      'customer_phone',
      'customer_name',
      'chat_id',
    ]) {
      await queryRunner.query(
        `ALTER TABLE ${t} DROP COLUMN IF EXISTS "${col}"`,
      );
    }
  }
}
