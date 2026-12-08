import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qo'shimcha ishlar sexda ham: «Dazmol», «Chang qoqish» — o'z navbati va haqi
 * bilan. Eski qo'shimchalar (`services.addons`) o'zgarmaydi: `always` va `pay`
 * yo'q bo'lsa — tanlanadigan va haqsiz. `down()` enum qiymatini O'CHIRMAYDI.
 */
export class ItemWorks1796800000000 implements MigrationInterface {
  name = 'ItemWorks1796800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."order_item_work_logs_role_enum" ADD VALUE IF NOT EXISTS 'extra'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."order_activity_logs_activity_type_enum" ADD VALUE IF NOT EXISTS 'item_work'`,
    );
    await queryRunner.query(`
      ALTER TABLE "order_item_work_logs"
        ADD COLUMN IF NOT EXISTS "work_name" character varying(60),
        ADD COLUMN IF NOT EXISTS "work_id" uuid`);
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "workshop_works" jsonb NOT NULL DEFAULT '[]'`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "driver_work_pay" jsonb`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "order_item_works" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "company_id" uuid NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "order_item_id" uuid NOT NULL,
        "addon_id" uuid NOT NULL,
        "name" character varying(60) NOT NULL,
        "leg" character varying(20) NOT NULL,
        "worker_id" uuid,
        "started_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "done_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_order_item_works" PRIMARY KEY ("id"),
        CONSTRAINT "FK_order_item_works_item" FOREIGN KEY ("order_item_id")
          REFERENCES "order_items"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_order_item_works_worker" FOREIGN KEY ("worker_id")
          REFERENCES "users"("id") ON DELETE SET NULL
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_order_item_works_item_addon" ON "order_item_works" ("order_item_id", "addon_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "order_item_works"`);
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN IF EXISTS "driver_work_pay"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "workshop_works"`,
    );
    await queryRunner.query(`
      ALTER TABLE "order_item_work_logs"
        DROP COLUMN IF EXISTS "work_id",
        DROP COLUMN IF EXISTS "work_name"`);
  }
}
