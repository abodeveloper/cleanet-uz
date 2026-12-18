import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sex xizmatlarida quritish vaqti bo‘sh — kartada vaqt yo‘q (egasi, 2026-12-17).
 * Default 4 soat (`DEFAULT_SERVICE_DRYING_MINUTES`); joyida yuvishga tegmaydi.
 * Allaqachon yuvilgan, lekin `dry_ready_at` ≈ `washed_at` bo‘lgan buyumlar
 * ham shu xizmat vaqtiga yangilanadi.
 */
export class DefaultDryingMinutes1798200000000 implements MigrationInterface {
  name = 'DefaultDryingMinutes1798200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "services"
         SET "drying_minutes" = 240
       WHERE "drying_minutes" IS NULL
         AND "fulfillment_scope" <> 'on_site'
    `);
    await queryRunner.query(`
      UPDATE "order_items" i
         SET "dry_ready_at" = i."washed_at" + (s."drying_minutes" * INTERVAL '1 minute')
        FROM "services" s
       WHERE s.id = i.service_id
         AND i."washed_at" IS NOT NULL
         AND i."item_status" = 'washed'
         AND s."drying_minutes" IS NOT NULL
         AND s."drying_minutes" > 0
         AND (
           i."dry_ready_at" IS NULL
           OR i."dry_ready_at" <= i."washed_at"
         )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Default qiymatni olib tashlash xavfli — egasi sozlagan 240 ham o‘chardi.
    void queryRunner;
  }
}
