import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Murojaat qaysi e'londan kelgani (Kabinetdagi e'lon formasi, `?ann=`). */
export class RequestAnnouncement1793810000000 implements MigrationInterface {
  name = 'RequestAnnouncement1793810000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "customer_order_requests"
        ADD COLUMN IF NOT EXISTS "announcement_id" uuid,
        ADD COLUMN IF NOT EXISTS "announcement_title" varchar(120)
    `);
    await queryRunner.query(`
      DO $$ BEGIN
        ALTER TABLE "customer_order_requests"
          ADD CONSTRAINT "FK_customer_order_requests_announcement"
          FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE SET NULL;
      EXCEPTION WHEN duplicate_object THEN NULL; END $$
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_customer_order_requests_announcement"
        ON "customer_order_requests" ("announcement_id") WHERE "announcement_id" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "customer_order_requests"
        DROP CONSTRAINT IF EXISTS "FK_customer_order_requests_announcement",
        DROP COLUMN IF EXISTS "announcement_title",
        DROP COLUMN IF EXISTS "announcement_id"
    `);
  }
}
