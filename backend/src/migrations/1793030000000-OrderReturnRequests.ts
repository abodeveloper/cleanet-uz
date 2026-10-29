import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `order_return_requests` — haydovchi dispetcher bergan buyurtmani
 * qaytarishni SO'RAYDI; so'rov logistika taxtasida qaror kutadi (ilgari
 * faqat bildirishnoma edi va yo'qolib ketardi). Buyurtmaga bitta ochiq so'rov.
 */
export class OrderReturnRequests1793030000000 implements MigrationInterface {
  name = 'OrderReturnRequests1793030000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "order_return_requests" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "company_id" uuid NOT NULL,
        "order_id" uuid NOT NULL,
        "leg" varchar(8) NOT NULL,
        "driver_id" uuid NOT NULL,
        "reason" varchar(16),
        "note" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "resolved_at" timestamptz,
        "resolved_by_id" uuid,
        "resolution" varchar(16),
        "resolution_note" text,
        CONSTRAINT "PK_order_return_requests" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_order_return_requests_open" ON "order_return_requests" ("company_id", "resolved_at")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_order_return_requests_open" ON "order_return_requests" ("order_id", "leg") WHERE "resolved_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "order_return_requests"`);
  }
}
