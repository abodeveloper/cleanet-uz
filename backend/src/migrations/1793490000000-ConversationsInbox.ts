import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * «Yozishmalar» (2026-11-19): murojaatdagi ichki izohlar va korxonaning
 * tez javoblari.
 */
export class ConversationsInbox1793490000000 implements MigrationInterface {
  name = 'ConversationsInbox1793490000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "order_request_notes" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "request_id" uuid NOT NULL,
        "author_id" uuid,
        "text" text NOT NULL,
        CONSTRAINT "PK_order_request_notes" PRIMARY KEY ("id")
      )`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_order_request_notes_request" ON "order_request_notes" ("request_id", "created_at")`,
    );
    await queryRunner.query(
      `ALTER TABLE "companies" ADD COLUMN IF NOT EXISTS "quick_replies" jsonb NOT NULL DEFAULT '[]'::jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "companies" DROP COLUMN IF EXISTS "quick_replies"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "order_request_notes"`);
  }
}
