import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Hodisa yetkazish navbati (transactional outbox).
 *
 * Ilgari hodisa faqat jarayon ichidagi `EventEmitter2` orqali tarqalardi:
 * tinglovchi xato bersa yoki jarayon o'lsa, ish izsiz yo'qolardi. Endi jurnal
 * yozuvi bilan bir tranzaksiyada navbatga qator tushadi va bajarilmagani cron
 * orqali qayta urinib ko'riladi.
 *
 * Har iste'molchi (`consumer`) o'z qatorini oladi — bittasining xatosi
 * boshqasini to'xtatmaydi.
 */
export class EventOutbox1789700000000 implements MigrationInterface {
  name = 'EventOutbox1789700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Postgres'da `CREATE TYPE IF NOT EXISTS` yo'q. Dev bazada
    // `DB_SYNCHRONIZE=true` turni allaqachon yaratgan bo'lishi mumkin.
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."event_outbox_status_enum"
          AS ENUM('pending', 'processing', 'delivered', 'failed');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "public"."event_outbox_consumer_enum"
          AS ENUM('notifications', 'quality_follow_up', 'sales_follow_up');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "event_outbox" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "activity_log_id" uuid NOT NULL,
        "consumer" "public"."event_outbox_consumer_enum" NOT NULL,
        "status" "public"."event_outbox_status_enum" NOT NULL DEFAULT 'pending',
        "attempts" integer NOT NULL DEFAULT 0,
        "next_attempt_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "last_error" text,
        "delivered_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_event_outbox" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "event_outbox"
          ADD CONSTRAINT "FK_242441c17f0cbca24f621abfaad"
          FOREIGN KEY ("activity_log_id") REFERENCES "order_activity_logs"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION;
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$
    `);
    // Bir jurnal yozuvi + bir iste'molchi = bitta qator.
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_event_outbox_activity_consumer"
        ON "event_outbox" ("activity_log_id", "consumer")
    `);
    // Zaxira yo'l (cron) faqat tugallanmagan qatorlarni qidiradi.
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_event_outbox_due"
        ON "event_outbox" ("status", "next_attempt_at")
        WHERE status IN ('pending', 'processing')
    `);

    // Qayta urinishda takror xabar chiqmasligi uchun manba bog'lanishi.
    await queryRunner.query(`
      ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "source_activity_id" uuid
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_notifications_source_recipient_type"
        ON "notifications" ("source_activity_id", "recipient_id", "type")
        WHERE "source_activity_id" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."UQ_notifications_source_recipient_type"`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" DROP COLUMN IF EXISTS "source_activity_id"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "event_outbox"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."event_outbox_consumer_enum"`,
    );
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."event_outbox_status_enum"`);
  }
}
