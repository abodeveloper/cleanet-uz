import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Operator/haydovchi foizlarini buyurtmada muzlatadi.
 * - Operator: yaratilganda
 * - Pickup: olib kelish yakunida
 * - Delivery: yetkazish yakunida
 */
export class OrderLogisticsRateSnapshot1784706000000
  implements MigrationInterface
{
  name = 'OrderLogisticsRateSnapshot1784706000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        ADD COLUMN IF NOT EXISTS "operator_commission_percent" numeric(6,3),
        ADD COLUMN IF NOT EXISTS "operator_per_order" numeric(12,2),
        ADD COLUMN IF NOT EXISTS "operator_min_order_amount" numeric(12,2),
        ADD COLUMN IF NOT EXISTS "driver_pickup_percent" numeric(6,3),
        ADD COLUMN IF NOT EXISTS "driver_delivery_percent" numeric(6,3)
    `);

    // Eski buyurtmalar: joriy sozlama / reja (tarix yo'q).
    await queryRunner.query(`
      UPDATE "orders" o
      SET
        "operator_commission_percent" = COALESCE(
          (
            SELECT CASE
              WHEN cp."inherit_rates" = false
                THEN cp."operator_commission_percent"
              ELSE NULL
            END
            FROM "compensation_plans" cp
            WHERE cp."company_id" = o."company_id"
              AND cp."worker_id" = o."operator_id"
            LIMIT 1
          ),
          ps."operator_commission_percent",
          0
        ),
        "operator_per_order" = COALESCE(
          (
            SELECT CASE
              WHEN cp."inherit_rates" = false
                THEN cp."operator_per_order"
              ELSE NULL
            END
            FROM "compensation_plans" cp
            WHERE cp."company_id" = o."company_id"
              AND cp."worker_id" = o."operator_id"
            LIMIT 1
          ),
          ps."operator_per_order",
          0
        ),
        "operator_min_order_amount" = COALESCE(
          (
            SELECT NULLIF(cp."operator_min_order_amount", 0)
            FROM "compensation_plans" cp
            WHERE cp."company_id" = o."company_id"
              AND cp."worker_id" = o."operator_id"
            LIMIT 1
          ),
          ps."operator_min_order_amount",
          0
        )
      FROM "payroll_settings" ps
      WHERE ps."company_id" = o."company_id"
        AND o."operator_id" IS NOT NULL
        AND o."operator_commission_percent" IS NULL
    `);

    await queryRunner.query(`
      UPDATE "orders" o
      SET "driver_pickup_percent" = COALESCE(
        (
          SELECT CASE
            WHEN cp."inherit_rates" = false
              THEN cp."driver_pickup_percent"
            ELSE NULL
          END
          FROM "compensation_plans" cp
          WHERE cp."company_id" = o."company_id"
            AND cp."worker_id" = o."driver_id"
          LIMIT 1
        ),
        ps."driver_pickup_percent",
        0
      )
      FROM "payroll_settings" ps
      WHERE ps."company_id" = o."company_id"
        AND o."picked_up_at" IS NOT NULL
        AND o."driver_id" IS NOT NULL
        AND o."driver_pickup_percent" IS NULL
    `);

    await queryRunner.query(`
      UPDATE "orders" o
      SET "driver_delivery_percent" = COALESCE(
        (
          SELECT CASE
            WHEN cp."inherit_rates" = false
              THEN cp."driver_delivery_percent"
            ELSE NULL
          END
          FROM "compensation_plans" cp
          WHERE cp."company_id" = o."company_id"
            AND cp."worker_id" = o."delivery_driver_id"
          LIMIT 1
        ),
        ps."driver_delivery_percent",
        0
      )
      FROM "payroll_settings" ps
      WHERE ps."company_id" = o."company_id"
        AND o."delivered_at" IS NOT NULL
        AND o."delivery_driver_id" IS NOT NULL
        AND o."driver_delivery_percent" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "orders"
        DROP COLUMN IF EXISTS "driver_delivery_percent",
        DROP COLUMN IF EXISTS "driver_pickup_percent",
        DROP COLUMN IF EXISTS "operator_min_order_amount",
        DROP COLUMN IF EXISTS "operator_per_order",
        DROP COLUMN IF EXISTS "operator_commission_percent"
    `);
  }
}
