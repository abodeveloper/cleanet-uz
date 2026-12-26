import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Odamning oldingi murojaati chat yoki Instagram bo'yicha qidiriladi
 * (`returnToPreviousOwner` — har daqiqa, `ensureChatRequest` — har xabarda).
 * Indekssiz korxonaning hamma murojaati o'qilardi: 60 000 tada 11 soniya.
 */
export class LeadPersonIndexes1800500000000 implements MigrationInterface {
  name = 'LeadPersonIndexes1800500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_order_requests_company_chat"
         ON "customer_order_requests" ("company_id", "chat_id") WHERE "chat_id" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_order_requests_company_instagram"
         ON "customer_order_requests" ("company_id", "instagram_sender_id") WHERE "instagram_sender_id" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_order_requests_company_instagram"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_order_requests_company_chat"`,
    );
  }
}
