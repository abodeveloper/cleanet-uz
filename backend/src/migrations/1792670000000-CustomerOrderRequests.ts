import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Botdan buyurtma so'rovlari ALOHIDA jadvalga chiqdi
 * (`customer_order_requests`, «Botdan so'rovlar» sahifasi).
 *
 * Avval ular qo'ng'iroqlar navbatiga (`customer_follow_ups`,
 * `reason_category = 'bot_request'`) yozilardi va operatorning o'zi
 * rejalashtirgan qayta qo'ng'iroqlar bilan aralashib ketardi. Mavjud
 * yozuvlar shu yerga KO'CHIRILADI (izoh `comment` ga — tuzilgan maydonlar
 * eski yozuvda yo'q edi) va navbatdan o'chiriladi: ular qo'ng'iroq emas.
 */
export class CustomerOrderRequests1792670000000 implements MigrationInterface {
  name = 'CustomerOrderRequests1792670000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "customer_order_requests" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "customer_id" uuid NOT NULL,
        "source" character varying(16) NOT NULL DEFAULT 'telegram',
        "status" character varying(16) NOT NULL DEFAULT 'pending',
        "new_customer" boolean NOT NULL DEFAULT false,
        "fulfillment_mode" character varying(16),
        "services" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "location_lat" numeric(10,7),
        "location_lng" numeric(10,7),
        "address_text" text,
        "preferred_when" character varying(16) NOT NULL DEFAULT 'agree',
        "comment" text,
        "order_id" uuid,
        "handled_by_id" uuid,
        "handled_at" TIMESTAMP WITH TIME ZONE,
        "reject_reason" text,
        CONSTRAINT "PK_customer_order_requests" PRIMARY KEY ("id"),
        CONSTRAINT "FK_customer_order_requests_customer" FOREIGN KEY ("customer_id")
          REFERENCES "customers"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_customer_order_requests_order" FOREIGN KEY ("order_id")
          REFERENCES "orders"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_customer_order_requests_handled_by" FOREIGN KEY ("handled_by_id")
          REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_order_requests_company_status" ON "customer_order_requests" ("company_id", "status", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_order_requests_company_customer" ON "customer_order_requests" ("company_id", "customer_id")`,
    );

    // Eski so'rovlarni ko'chirish (qo'ng'iroqlar navbatidan).
    await queryRunner.query(`
      INSERT INTO "customer_order_requests"
        ("company_id", "created_at", "updated_at", "customer_id", "status",
         "comment", "order_id", "handled_at", "reject_reason")
      SELECT f."company_id", f."created_at", f."updated_at", f."customer_id",
        CASE f."status"
          WHEN 'pending' THEN 'pending'
          WHEN 'converted' THEN 'converted'
          WHEN 'cancelled' THEN 'cancelled'
          ELSE 'rejected'
        END,
        f."notes", f."order_id", f."completed_at",
        CASE WHEN f."status" IN ('pending', 'converted', 'cancelled')
          THEN NULL ELSE f."outcome_note" END
      FROM "customer_follow_ups" f
      WHERE f."reason_category" = 'bot_request'
    `);
    await queryRunner.query(
      `DELETE FROM "customer_follow_ups" WHERE "reason_category" = 'bot_request'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "customer_order_requests"`);
  }
}
