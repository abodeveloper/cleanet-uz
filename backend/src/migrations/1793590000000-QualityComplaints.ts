import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sifat shikoyati — ISH (mas'ul, holat, yechim). Mavjud «norozi» sifat
 * qo'ng'iroqlari va 1–3 ⭐ baholar YOPILGAN tarix sifatida ko'chmaydi —
 * faqat oxirgi 30 kundagi ochiq bo'lishi kerak bo'lganlari ochiladi.
 */
export class QualityComplaints1793590000000 implements MigrationInterface {
  name = 'QualityComplaints1793590000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE IF NOT EXISTS "quality_complaints" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(),
      "company_id" uuid NOT NULL,
      "created_at" TIMESTAMP NOT NULL DEFAULT now(),
      "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
      "order_id" uuid NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
      "customer_id" uuid REFERENCES "customers"("id") ON DELETE SET NULL,
      "status" varchar(16) NOT NULL DEFAULT 'open',
      "reason" varchar(32),
      "bot_rating" int,
      "from_bot" boolean NOT NULL DEFAULT false,
      "from_call" boolean NOT NULL DEFAULT false,
      "from_staff" boolean NOT NULL DEFAULT false,
      "item_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "handover_said_ok" boolean NOT NULL DEFAULT false,
      "log" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "owner_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
      "owner_at" timestamptz,
      "resolution" varchar(16),
      "resolution_note" text,
      "resolved_by_id" uuid,
      "resolved_at" timestamptz,
      "reminded_at" timestamptz,
      CONSTRAINT "PK_quality_complaints" PRIMARY KEY ("id")
    )`);
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_quality_complaints_open_order" ON "quality_complaints" ("order_id") WHERE "status" = 'open'`,
    );
    await q.query(`ALTER TABLE "customer_follow_ups" ADD COLUMN IF NOT EXISTS "rating" int`);
    await q.query(`ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "handover_check" varchar(16)`);
    await q.query(`ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "handover_check_by_id" uuid`);
    await q.query(`ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "handover_check_at" timestamptz`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_quality_complaints_company_status" ON "quality_complaints" ("company_id", "status")`,
    );
    // Oxirgi 30 kundagi past baholar va «norozi» qo'ng'iroqlar — ochiq shikoyat.
    // Vaqt va tarix — asl hodisadan (baho qo'yilgan payt), ko'chirilgan payt emas.
    await q.query(`INSERT INTO "quality_complaints"
        ("company_id", "order_id", "customer_id", "reason", "bot_rating", "from_bot", "from_call",
         "created_at", "log")
      SELECT o.company_id, o.id, o.customer_id, o.customer_rating_reason,
             CASE WHEN o.customer_rating <= 3 THEN o.customer_rating END,
             COALESCE(o.customer_rating <= 3, false),
             EXISTS (SELECT 1 FROM customer_follow_ups f
                      WHERE f.order_id = o.id AND f.kind = 'quality' AND f.has_complaint),
             COALESCE(
               CASE WHEN o.customer_rating <= 3 THEN o.customer_rated_at END,
               (SELECT MIN(f.completed_at) FROM customer_follow_ups f
                 WHERE f.order_id = o.id AND f.kind = 'quality' AND f.has_complaint),
               now()),
             CASE WHEN o.customer_rating <= 3 THEN jsonb_build_array(jsonb_build_object(
               'at', o.customer_rated_at, 'kind', 'bot', 'byId', NULL, 'byName', NULL,
               'rating', o.customer_rating, 'text', o.customer_rating_comment))
             ELSE '[]'::jsonb END
        FROM orders o
       WHERE (o.customer_rating <= 3 AND o.customer_rated_at >= now() - interval '30 days')
          OR EXISTS (SELECT 1 FROM customer_follow_ups f
                      WHERE f.order_id = o.id AND f.kind = 'quality' AND f.has_complaint
                        AND f.completed_at >= now() - interval '30 days')
      ON CONFLICT DO NOTHING`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "quality_complaints"`);
    await q.query(`ALTER TABLE "customer_follow_ups" DROP COLUMN IF EXISTS "rating"`);
    await q.query(`ALTER TABLE "orders" DROP COLUMN IF EXISTS "handover_check"`);
    await q.query(`ALTER TABLE "orders" DROP COLUMN IF EXISTS "handover_check_by_id"`);
    await q.query(`ALTER TABLE "orders" DROP COLUMN IF EXISTS "handover_check_at"`);
  }
}
