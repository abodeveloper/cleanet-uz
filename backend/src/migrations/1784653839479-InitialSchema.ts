import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1784653839479 implements MigrationInterface {
  name = 'InitialSchema1784653839479';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // uuid_generate_v4() uchun (yangi/bo'sh Postgres serverlarida shart).
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await queryRunner.query(
      `CREATE TYPE "public"."companies_subscription_status_enum" AS ENUM('trial', 'active', 'suspended', 'cancelled')`,
    );
    await queryRunner.query(
      `CREATE TABLE "companies" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(255) NOT NULL, "phone" character varying(20), "subscription_status" "public"."companies_subscription_status_enum" NOT NULL DEFAULT 'trial', "is_active" boolean NOT NULL DEFAULT true, "logo_url" character varying(512), "waiver_max_amount" numeric(12,2) NOT NULL DEFAULT '5000', "waiver_comment_threshold" numeric(12,2) NOT NULL DEFAULT '5000', "quality_call_enabled" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_d4bc3e82a314fa9e29f652c2c22" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."customers_segment_enum" AS ENUM('narx', 'sifat', 'premium', 'blacklist')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."customers_source_enum" AS ENUM('instagram', 'telegram', 'referral', 'manual')`,
    );
    await queryRunner.query(
      `CREATE TABLE "customers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "full_name" character varying(255) NOT NULL, "phone_number" character varying(20) NOT NULL, "phone_number2" character varying(20), "address" text, "segment" "public"."customers_segment_enum" NOT NULL DEFAULT 'narx', "source" "public"."customers_source_enum" NOT NULL DEFAULT 'manual', "source_note" character varying(255), "location_lat" numeric(10,7), "location_lng" numeric(10,7), "debt_balance" numeric(12,2) NOT NULL DEFAULT '0', "debt_due_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_133ec679a801fab5e070f73d3ea" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_c7394e23cee3906898dc219c5c" ON "customers" ("company_id", "phone_number") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."services_unit_type_enum" AS ENUM('sq_meter', 'piece', 'kg')`,
    );
    await queryRunner.query(
      `CREATE TABLE "services" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "name" character varying(255) NOT NULL, "price_per_unit" numeric(12,2) NOT NULL, "unit_type" "public"."services_unit_type_enum" NOT NULL, "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_ba2d347a3168a296416c6c5ccb2" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_c573a49640defc85cb732757f9" ON "services" ("company_id", "name") `,
    );
    await queryRunner.query(
      `CREATE TABLE "order_item_washers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "order_item_id" uuid NOT NULL, "worker_id" uuid NOT NULL, "is_lead" boolean NOT NULL DEFAULT false, "approved" boolean NOT NULL DEFAULT true, "share" numeric(6,4) NOT NULL DEFAULT '1', CONSTRAINT "PK_fe499ce5a7806ab38e95b8251e6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_029d46b3ece916791a55b4f445" ON "order_item_washers" ("company_id", "order_item_id", "worker_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "order_item_packagers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "order_item_id" uuid NOT NULL, "worker_id" uuid NOT NULL, "is_lead" boolean NOT NULL DEFAULT false, "approved" boolean NOT NULL DEFAULT true, "share" numeric(6,4) NOT NULL DEFAULT '1', CONSTRAINT "PK_2529c3af43a5b093cb6a606006f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_f9588b64b6901b92c078454976" ON "order_item_packagers" ("company_id", "order_item_id", "worker_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."order_items_item_status_enum" AS ENUM('pending', 'in_transit', 'queued', 'washing', 'washed', 'packaging', 'packaged', 'pending_intake', 'pending_storage', 'in_storage', 'ready_for_delivery', 'out_for_delivery', 'completed', 'cancelled')`,
    );
    await queryRunner.query(
      `CREATE TABLE "order_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "order_id" uuid NOT NULL, "service_id" uuid NOT NULL, "short_id" character varying(50) NOT NULL, "width" numeric(8,2), "length" numeric(8,2), "area" numeric(10,2), "quantity" integer NOT NULL DEFAULT '1', "unit_price" numeric(12,2), "item_status" "public"."order_items_item_status_enum" NOT NULL DEFAULT 'pending', "worker_id" uuid, "packager_id" uuid, "rack_number" character varying(50), "is_rewash" boolean NOT NULL DEFAULT false, "rewash_requested_by_id" uuid, "rewash_requested_by_role" character varying(30), "rewash_reason" text, "rewash_photos" jsonb NOT NULL DEFAULT '[]'::jsonb, "kpi_counted" boolean NOT NULL DEFAULT false, "evidence_url" text, "evidence_note" text, "defect_photos" jsonb NOT NULL DEFAULT '[]'::jsonb, "defect_note" text, "washed_at" TIMESTAMP WITH TIME ZONE, "packaged_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_005269d8574e6fac0493715c308" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_358ce7c395b3969198e4f7eb75" ON "order_items" ("company_id", "short_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."payments_payment_method_enum" AS ENUM('cash', 'click', 'terminal')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."payments_status_enum" AS ENUM('pending', 'completed', 'failed', 'refunded')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."payments_type_enum" AS ENUM('order', 'advance', 'debt_repayment')`,
    );
    await queryRunner.query(
      `CREATE TABLE "payments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "order_id" uuid NOT NULL, "amount" numeric(12,2) NOT NULL, "payment_method" "public"."payments_payment_method_enum" NOT NULL, "status" "public"."payments_status_enum" NOT NULL DEFAULT 'completed', "type" "public"."payments_type_enum" NOT NULL DEFAULT 'order', "collected_by_id" uuid, "confirmed_by_id" uuid, "confirmed_at" TIMESTAMP WITH TIME ZONE, "receipt_url" text, "recorded_by_id" uuid, CONSTRAINT "PK_197ab7af18c93fbb0c9b28b4a59" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."orders_status_enum" AS ENUM('pending', 'in_transit', 'queued', 'washing', 'washed', 'packaging', 'packaged', 'pending_intake', 'pending_storage', 'in_storage', 'ready_for_delivery', 'out_for_delivery', 'completed', 'cancelled')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."orders_priority_enum" AS ENUM('normal', 'express')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."orders_intake_reason_enum" AS ENUM('pickup', 'rework', 'not_accepted')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."orders_discount_type_enum" AS ENUM('none', 'percent', 'amount')`,
    );
    await queryRunner.query(
      `CREATE TABLE "orders" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "order_number" integer NOT NULL, "customer_id" uuid NOT NULL, "operator_id" uuid, "driver_id" uuid, "delivery_driver_id" uuid, "status" "public"."orders_status_enum" NOT NULL DEFAULT 'pending', "priority" "public"."orders_priority_enum" NOT NULL DEFAULT 'normal', "intake_reason" "public"."orders_intake_reason_enum", "intake_disposition" character varying(20), "pickup_scheduled_at" TIMESTAMP WITH TIME ZONE, "delivery_scheduled_at" TIMESTAMP WITH TIME ZONE, "picked_up_at" TIMESTAMP WITH TIME ZONE, "delivered_at" TIMESTAMP WITH TIME ZONE, "completed_at" TIMESTAMP WITH TIME ZONE, "delivery_notes" text, "pickup_payroll_id" uuid, "delivery_payroll_id" uuid, "operator_payroll_id" uuid, "driver_note" text, "cancel_reason" text, "cancelled_at" TIMESTAMP WITH TIME ZONE, "cancelled_by_id" uuid, "warehouse_location" character varying(50), "stored_at" TIMESTAMP WITH TIME ZONE, "storage_reason" text, "expected_retrieval_at" TIMESTAMP WITH TIME ZONE, "stored_by_id" uuid, "subtotal_amount" numeric(12,2) NOT NULL DEFAULT '0', "total_amount" numeric(12,2) NOT NULL DEFAULT '0', "paid_amount" numeric(12,2) NOT NULL DEFAULT '0', "waived_amount" numeric(12,2) NOT NULL DEFAULT '0', "waive_reason" text, "discount_type" "public"."orders_discount_type_enum" NOT NULL DEFAULT 'none', "discount_percent" numeric(5,2) NOT NULL DEFAULT '0', "discount_value" numeric(12,2) NOT NULL DEFAULT '0', "service_price_overrides" jsonb, "parent_order_id" uuid, "notes" text, CONSTRAINT "PK_710e2d4957aa5878dfe94e4ac2f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_d95ebf731e4f442488d77d20f2" ON "orders" ("company_id", "order_number") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."users_role_enum" AS ENUM('super_admin', 'company_admin', 'operator', 'cashier', 'driver', 'washer', 'packager')`,
    );
    await queryRunner.query(
      `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "full_name" character varying(255) NOT NULL, "phone" character varying(20) NOT NULL, "password_hash" character varying(255) NOT NULL, "role" "public"."users_role_enum" NOT NULL, "is_active" boolean NOT NULL DEFAULT true, "monthly_salary" numeric(12,2) NOT NULL DEFAULT '0', "avatar_url" character varying(512), "preferred_locale" character varying(10), "theme_mode" character varying(10), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_a000cca60bcf04454e72769949" ON "users" ("phone") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."payroll_entries_role_enum" AS ENUM('washer', 'packager', 'driver', 'operator', 'cashier', 'company_admin')`,
    );
    await queryRunner.query(
      `CREATE TABLE "payroll_entries" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "payroll_id" uuid NOT NULL, "worker_id" uuid NOT NULL, "role" "public"."payroll_entries_role_enum" NOT NULL, "work_count" numeric(12,4) NOT NULL DEFAULT '0', "total_measure" numeric(14,4) NOT NULL DEFAULT '0', "base_amount" numeric(14,2) NOT NULL DEFAULT '0', "variable_amount" numeric(14,2) NOT NULL DEFAULT '0', "bonus_amount" numeric(14,2) NOT NULL DEFAULT '0', "penalty_amount" numeric(14,2) NOT NULL DEFAULT '0', "rewash_count" numeric(12,4) NOT NULL DEFAULT '0', "earned_amount" numeric(14,2) NOT NULL DEFAULT '0', CONSTRAINT "PK_749b8c91480734ee1e616d4456d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_51968aecc160fe796f3b1a43cc" ON "payroll_entries" ("company_id", "worker_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_bff66498258495615a99cc900a" ON "payroll_entries" ("company_id", "payroll_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."payrolls_status_enum" AS ENUM('draft', 'finalized', 'voided')`,
    );
    await queryRunner.query(
      `CREATE TABLE "payrolls" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "period_from" TIMESTAMP WITH TIME ZONE NOT NULL, "period_to" TIMESTAMP WITH TIME ZONE NOT NULL, "status" "public"."payrolls_status_enum" NOT NULL DEFAULT 'finalized', "total_amount" numeric(14,2) NOT NULL DEFAULT '0', "work_log_count" integer NOT NULL DEFAULT '0', "created_by_id" uuid, "expense_id" uuid, "voided_at" TIMESTAMP WITH TIME ZONE, "voided_by_id" uuid, "void_reason" text, CONSTRAINT "PK_4fc19dcf3522661435565b5ecf3" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_29456b074b0a36905a30c41614" ON "payrolls" ("company_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."payroll_settings_pay_model_enum" AS ENUM('per_unit', 'percent')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."payroll_settings_rewash_penalty_mode_enum" AS ENUM('per_return', 'free_quota', 'rate_threshold', 'flat_if_any')`,
    );
    await queryRunner.query(
      `CREATE TABLE "payroll_settings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "pay_model" "public"."payroll_settings_pay_model_enum" NOT NULL DEFAULT 'per_unit', "washer_per_sqm" numeric(12,2) NOT NULL DEFAULT '0', "washer_per_piece" numeric(12,2) NOT NULL DEFAULT '0', "washer_per_kg" numeric(12,2) NOT NULL DEFAULT '0', "packager_per_sqm" numeric(12,2) NOT NULL DEFAULT '0', "packager_per_piece" numeric(12,2) NOT NULL DEFAULT '0', "packager_per_kg" numeric(12,2) NOT NULL DEFAULT '0', "washer_percent" numeric(6,3) NOT NULL DEFAULT '0', "packager_percent" numeric(6,3) NOT NULL DEFAULT '0', "driver_pickup_percent" numeric(6,3) NOT NULL DEFAULT '0', "driver_delivery_percent" numeric(6,3) NOT NULL DEFAULT '0', "operator_commission_percent" numeric(6,3) NOT NULL DEFAULT '0', "operator_per_order" numeric(12,2) NOT NULL DEFAULT '0', "operator_min_order_amount" numeric(14,2) NOT NULL DEFAULT '0', "rewash_penalty_mode" "public"."payroll_settings_rewash_penalty_mode_enum" NOT NULL DEFAULT 'per_return', "rewash_penalty_fixed" numeric(12,2) NOT NULL DEFAULT '0', "rewash_free_quota" integer NOT NULL DEFAULT '0', "rewash_rate_threshold_percent" numeric(6,3) NOT NULL DEFAULT '0', CONSTRAINT "PK_3af3a5d80e2d046e95031f39a0a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_7475b21788d848bcfa93c11280" ON "payroll_settings" ("company_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "order_sequences" ("company_id" uuid NOT NULL, "last_number" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_572be3370d7283eac5f1e494a8e" PRIMARY KEY ("company_id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."employee_payments_type_enum" AS ENUM('advance', 'settlement', 'reimbursement')`,
    );
    await queryRunner.query(
      `CREATE TABLE "employee_payments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "worker_id" uuid NOT NULL, "amount" numeric(14,2) NOT NULL, "type" "public"."employee_payments_type_enum" NOT NULL, "paid_at" TIMESTAMP WITH TIME ZONE NOT NULL, "note" text, "payroll_id" uuid, "recorded_by_id" uuid, CONSTRAINT "PK_f4c561702cabc573a8f68cf0c1e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5de2803816391bcfd7d4fc5a91" ON "employee_payments" ("company_id", "worker_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."expenses_category_enum" AS ENUM('water', 'electricity', 'gas', 'rent', 'salary', 'chemicals', 'fuel', 'transport', 'equipment', 'tax', 'other')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."expenses_status_enum" AS ENUM('pending', 'approved', 'rejected')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."expenses_paid_by_enum" AS ENUM('company_cash', 'employee')`,
    );
    await queryRunner.query(
      `CREATE TABLE "expenses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "amount" numeric(12,2) NOT NULL, "category" "public"."expenses_category_enum" NOT NULL, "note" text, "receipt_url" text, "spent_at" TIMESTAMP WITH TIME ZONE NOT NULL, "status" "public"."expenses_status_enum" NOT NULL DEFAULT 'pending', "paid_by" "public"."expenses_paid_by_enum" NOT NULL DEFAULT 'company_cash', "payer_id" uuid, "reimbursed_at" TIMESTAMP WITH TIME ZONE, "reimbursed_amount" numeric(12,2) NOT NULL DEFAULT '0', "reimbursement_payment_id" uuid, "created_by_id" uuid, "created_by_role" character varying(50), "reviewed_by_id" uuid, "reviewed_at" TIMESTAMP WITH TIME ZONE, "reject_reason" text, CONSTRAINT "PK_94c3ceb17e3140abc9282c20610" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a4808324310128bcdcef89f235" ON "expenses" ("company_id", "payer_id", "status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_23d893fb1192c6f386315b0fb9" ON "expenses" ("company_id", "status", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."payroll_adjustments_type_enum" AS ENUM('bonus', 'penalty')`,
    );
    await queryRunner.query(
      `CREATE TABLE "payroll_adjustments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "worker_id" uuid NOT NULL, "type" "public"."payroll_adjustments_type_enum" NOT NULL, "amount" numeric(14,2) NOT NULL, "note" text, "recorded_at" TIMESTAMP WITH TIME ZONE NOT NULL, "recorded_by_id" uuid, "expense_id" uuid, "payment_id" uuid, CONSTRAINT "PK_b9f99e1e3098779fb717ecfe093" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_bcddd40705ae9fd7987fcaeb74" ON "payroll_adjustments" ("company_id", "worker_id") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."order_item_work_logs_role_enum" AS ENUM('washer', 'packager')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."order_item_work_logs_status_enum" AS ENUM('counted', 'returned')`,
    );
    await queryRunner.query(
      `CREATE TABLE "order_item_work_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "order_item_id" uuid NOT NULL, "order_id" uuid NOT NULL, "worker_id" uuid NOT NULL, "role" "public"."order_item_work_logs_role_enum" NOT NULL, "share" numeric(6,4) NOT NULL DEFAULT '1', "status" "public"."order_item_work_logs_status_enum" NOT NULL DEFAULT 'counted', "completed_at" TIMESTAMP WITH TIME ZONE NOT NULL, "returned_at" TIMESTAMP WITH TIME ZONE, "returned_by_role" character varying(30), "returned_by_id" uuid, "rewash_reason" text, "paid_at" TIMESTAMP WITH TIME ZONE, "payroll_id" uuid, "penalty_payroll_id" uuid, CONSTRAINT "PK_bec5e2fc337168008032d95a45a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0c337d6a4e02c4be34d3da400d" ON "order_item_work_logs" ("company_id", "order_item_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1c526e23dd9cffeb56853b24f2" ON "order_item_work_logs" ("company_id", "worker_id", "role") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."order_activity_logs_activity_type_enum" AS ENUM('order_created', 'pickup_driver_assigned', 'delivery_driver_assigned', 'item_status_changed', 'washer_joined', 'washer_join_requested', 'washer_removed', 'packager_joined', 'packager_join_requested', 'packager_removed', 'payment_received', 'amount_waived', 'debt_repaid', 'payment_collected_by_driver', 'payment_handover_confirmed', 'order_closed', 'order_cancelled', 'order_split', 'order_claimed', 'en_route_confirmed', 'pickup_items_recorded', 'delivery_started', 'delivery_completed', 'order_item_corrected', 'order_updated', 'order_items_added', 'order_item_removed', 'storage_requested', 'returned_from_delivery', 'returned_for_rewash', 'intake_pending', 'intake_confirmed', 'storage_confirmed', 'storage_updated', 'retrieved_from_storage')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."order_activity_logs_from_status_enum" AS ENUM('pending', 'in_transit', 'queued', 'washing', 'washed', 'packaging', 'packaged', 'pending_intake', 'pending_storage', 'in_storage', 'ready_for_delivery', 'out_for_delivery', 'completed', 'cancelled')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."order_activity_logs_to_status_enum" AS ENUM('pending', 'in_transit', 'queued', 'washing', 'washed', 'packaging', 'packaged', 'pending_intake', 'pending_storage', 'in_storage', 'ready_for_delivery', 'out_for_delivery', 'completed', 'cancelled')`,
    );
    await queryRunner.query(
      `CREATE TABLE "order_activity_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "order_id" uuid NOT NULL, "order_item_id" uuid, "short_id" character varying(50), "activity_type" "public"."order_activity_logs_activity_type_enum" NOT NULL, "from_status" "public"."order_activity_logs_from_status_enum", "to_status" "public"."order_activity_logs_to_status_enum", "performed_by_id" uuid, "performed_by_role" character varying(50), "metadata" jsonb, CONSTRAINT "PK_ffc9660d50c8ab911a03150ce69" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6435acfec850729ea7e2e3a7ad" ON "order_activity_logs" ("company_id", "order_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."notifications_category_enum" AS ENUM('order', 'task', 'payment', 'warehouse', 'system')`,
    );
    await queryRunner.query(
      `CREATE TABLE "notifications" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "recipient_id" uuid NOT NULL, "category" "public"."notifications_category_enum" NOT NULL DEFAULT 'system', "type" character varying(60) NOT NULL, "title" character varying(200) NOT NULL, "body" text, "data" jsonb, "actor_id" uuid, "is_read" boolean NOT NULL DEFAULT false, "read_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_fa16560fe8bd4e57fbddce0031" ON "notifications" ("company_id", "recipient_id", "is_read", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "notification_reminders" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "reminder_key" character varying(120) NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_ad1ab784d37e61a0be7bce50475" UNIQUE ("reminder_key"), CONSTRAINT "PK_0e7c0b70bc6a541b606a1594784" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_ad1ab784d37e61a0be7bce5047" ON "notification_reminders" ("reminder_key") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."customer_follow_ups_kind_enum" AS ENUM('sales', 'quality')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."customer_follow_ups_status_enum" AS ENUM('pending', 'completed', 'cancelled', 'converted')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."customer_follow_ups_satisfaction_enum" AS ENUM('satisfied', 'neutral', 'dissatisfied')`,
    );
    await queryRunner.query(
      `CREATE TABLE "customer_follow_ups" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "customer_id" uuid NOT NULL, "operator_id" uuid, "kind" "public"."customer_follow_ups_kind_enum" NOT NULL DEFAULT 'sales', "scheduled_at" TIMESTAMP WITH TIME ZONE NOT NULL, "notes" text, "status" "public"."customer_follow_ups_status_enum" NOT NULL DEFAULT 'pending', "satisfaction" "public"."customer_follow_ups_satisfaction_enum", "has_complaint" boolean NOT NULL DEFAULT false, "outcome_note" text, "completed_at" TIMESTAMP WITH TIME ZONE, "order_id" uuid, CONSTRAINT "PK_b5d1fb0a9df2d5ca08ad8a6a60f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_quality_follow_up_per_order" ON "customer_follow_ups" ("order_id") WHERE "kind" = 'quality'`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b8fe0c80318093dc4b90051bba" ON "customer_follow_ups" ("company_id", "customer_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_bd8e9aa7d5f83e0b893e0af7df" ON "customer_follow_ups" ("company_id", "kind", "status", "scheduled_at") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."customer_call_logs_type_enum" AS ENUM('order_created', 'follow_up_scheduled', 'declined', 'follow_up_completed', 'follow_up_cancelled', 'follow_up_rescheduled', 'follow_up_no_order', 'follow_up_declined_after_call', 'follow_up_unreachable', 'quality_satisfied', 'quality_neutral', 'quality_complaint', 'quality_unreachable')`,
    );
    await queryRunner.query(
      `CREATE TABLE "customer_call_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "customer_id" uuid NOT NULL, "operator_id" uuid NOT NULL, "type" "public"."customer_call_logs_type_enum" NOT NULL, "phone_number" character varying(20) NOT NULL, "notes" text, "order_id" uuid, "follow_up_id" uuid, "scheduled_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_5374165a940ffaa6fa284e90863" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_804958ce57edea6c0404629be4" ON "customer_call_logs" ("company_id", "customer_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."compensation_plans_wage_type_enum" AS ENUM('monthly', 'daily')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."compensation_plans_pay_model_enum" AS ENUM('per_unit', 'percent')`,
    );
    await queryRunner.query(
      `CREATE TABLE "compensation_plans" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "worker_id" uuid NOT NULL, "wage_type" "public"."compensation_plans_wage_type_enum" NOT NULL DEFAULT 'monthly', "base_monthly" numeric(12,2) NOT NULL DEFAULT '0', "daily_rate" numeric(12,2) NOT NULL DEFAULT '0', "inherit_rates" boolean NOT NULL DEFAULT true, "pay_model" "public"."compensation_plans_pay_model_enum", "per_sqm" numeric(12,2) NOT NULL DEFAULT '0', "per_piece" numeric(12,2) NOT NULL DEFAULT '0', "per_kg" numeric(12,2) NOT NULL DEFAULT '0', "percent" numeric(6,3) NOT NULL DEFAULT '0', "driver_pickup_percent" numeric(6,3) NOT NULL DEFAULT '0', "driver_delivery_percent" numeric(6,3) NOT NULL DEFAULT '0', "operator_commission_percent" numeric(6,3) NOT NULL DEFAULT '0', "operator_per_order" numeric(12,2) NOT NULL DEFAULT '0', "operator_min_order_amount" numeric(14,2) NOT NULL DEFAULT '0', "rewash_penalty_fixed" numeric(12,2) NOT NULL DEFAULT '0', "pending_bonus" numeric(12,2) NOT NULL DEFAULT '0', CONSTRAINT "PK_04b9990665545ed3e60b19d19e8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_de8b4d8e982e25c1cea82f7d52" ON "compensation_plans" ("company_id", "worker_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "company_notification_settings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "preferences" jsonb NOT NULL DEFAULT '{}', "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_51da9a5045017580da9ca5f6534" UNIQUE ("company_id"), CONSTRAINT "PK_596b36f23e20175ec9876175503" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_51da9a5045017580da9ca5f653" ON "company_notification_settings" ("company_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "cash_close_records" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" uuid NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "business_date" date NOT NULL, "counted_cash" numeric(14,2) NOT NULL, "expected_cash" numeric(14,2), "cash_in" numeric(14,2), "expenses_total" numeric(14,2), "salary_paid" numeric(14,2), "difference" numeric(14,2), "note" text, "closed_at" TIMESTAMP WITH TIME ZONE, "closed_by_id" uuid, CONSTRAINT "UQ_57b49b65053b59777a82710f51c" UNIQUE ("company_id", "business_date"), CONSTRAINT "PK_f4026ffb5baeac5900b2648a318" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_57b49b65053b59777a82710f51" ON "cash_close_records" ("company_id", "business_date") `,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_washers" ADD CONSTRAINT "FK_5f652764eadfc5e7d8123509f6e" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_washers" ADD CONSTRAINT "FK_7200e75485d8fa486e6ed9dfba6" FOREIGN KEY ("worker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_packagers" ADD CONSTRAINT "FK_aeb8b82f0bd636125955d55c170" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_packagers" ADD CONSTRAINT "FK_59dd1440252f93ad72e131f6ce3" FOREIGN KEY ("worker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD CONSTRAINT "FK_145532db85752b29c57d2b7b1f1" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD CONSTRAINT "FK_4b7bcdfcab38cf99bc8ded5c48a" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD CONSTRAINT "FK_50c0e024c082c162649a6fc9e93" FOREIGN KEY ("worker_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD CONSTRAINT "FK_8071013552251b92744519386f5" FOREIGN KEY ("packager_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD CONSTRAINT "FK_2ef2953d0ecbc7801c03d8ebf77" FOREIGN KEY ("rewash_requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" ADD CONSTRAINT "FK_b2f7b823a21562eeca20e72b006" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" ADD CONSTRAINT "FK_f01c6758242865c661883a44d55" FOREIGN KEY ("collected_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" ADD CONSTRAINT "FK_e8fe12cc25d0796abbccc1380cf" FOREIGN KEY ("confirmed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" ADD CONSTRAINT "FK_48f20e5f3bafd282ca876aef968" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "FK_772d0ce0473ac2ccfa26060dbe9" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "FK_568f81ad6a0516344ef30f5ed86" FOREIGN KEY ("operator_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "FK_222cd7bf166a2d7a6aad9cdebee" FOREIGN KEY ("driver_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "FK_9ef04f48e468eec6fff9beb322b" FOREIGN KEY ("delivery_driver_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "FK_2cc05592859eba0cf60c44b80d3" FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "FK_f124185d2e475ae755b178ef1b7" FOREIGN KEY ("stored_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "FK_ed2489b39a3540cdcd21505f195" FOREIGN KEY ("parent_order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "FK_7ae6334059289559722437bcc1c" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payroll_entries" ADD CONSTRAINT "FK_9af5a52c53cddc5d9cc0e4f936d" FOREIGN KEY ("payroll_id") REFERENCES "payrolls"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payroll_entries" ADD CONSTRAINT "FK_e5ecfcd366e2ddb5c0420a57734" FOREIGN KEY ("worker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payrolls" ADD CONSTRAINT "FK_fcca9ece3fb39cbfdc13241802c" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payrolls" ADD CONSTRAINT "FK_a57377d3de7c0fb3aa46c8100d6" FOREIGN KEY ("voided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_sequences" ADD CONSTRAINT "FK_572be3370d7283eac5f1e494a8e" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "employee_payments" ADD CONSTRAINT "FK_63c4d073ecd13ac66a10ee207d8" FOREIGN KEY ("worker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "employee_payments" ADD CONSTRAINT "FK_11d04732fe563a900431538e5cb" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" ADD CONSTRAINT "FK_846b0e68882344c4de16ebc80ba" FOREIGN KEY ("payer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" ADD CONSTRAINT "FK_fd0e03ebb064cf048971b29d639" FOREIGN KEY ("reimbursement_payment_id") REFERENCES "employee_payments"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" ADD CONSTRAINT "FK_cb8a9ecdb628ea1befdbaf6e078" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" ADD CONSTRAINT "FK_01b9b60912e2cc1ebfc6e5b6441" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payroll_adjustments" ADD CONSTRAINT "FK_9b3c53eaa8f0f98f6bfdcd7bcdf" FOREIGN KEY ("worker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payroll_adjustments" ADD CONSTRAINT "FK_c297d2d83f51369a8a88c1e77d6" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payroll_adjustments" ADD CONSTRAINT "FK_baec2654297e077c3963f49810b" FOREIGN KEY ("expense_id") REFERENCES "expenses"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_work_logs" ADD CONSTRAINT "FK_1a80301f12abeb1fdb81b8cfc32" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_work_logs" ADD CONSTRAINT "FK_5e838bfd6170c22e5114f7fcbaf" FOREIGN KEY ("worker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_work_logs" ADD CONSTRAINT "FK_0ca8ed21c1313565a82d4ad1010" FOREIGN KEY ("returned_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_activity_logs" ADD CONSTRAINT "FK_ab8de6590a94e22d5583cbbb452" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_activity_logs" ADD CONSTRAINT "FK_4d1de26125084ddfb67de121279" FOREIGN KEY ("order_item_id") REFERENCES "order_items"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_activity_logs" ADD CONSTRAINT "FK_7c7357d1b64b7191b277df97f02" FOREIGN KEY ("performed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD CONSTRAINT "FK_5332a4daa46fd3f4e6625dd275d" FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_follow_ups" ADD CONSTRAINT "FK_ddca0f78090e533262ff3abfa9d" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_follow_ups" ADD CONSTRAINT "FK_3ce3dc86277c7469431eb0d3745" FOREIGN KEY ("operator_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_follow_ups" ADD CONSTRAINT "FK_535164a775f97de569f3b98c560" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_call_logs" ADD CONSTRAINT "FK_022033e35a631eaab40a4e12e11" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_call_logs" ADD CONSTRAINT "FK_92ef0298a33b749b833ce6366bb" FOREIGN KEY ("operator_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_call_logs" ADD CONSTRAINT "FK_179341ede8cb237b7ae107eb006" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_call_logs" ADD CONSTRAINT "FK_8b9c74b34fe7807407261d376e4" FOREIGN KEY ("follow_up_id") REFERENCES "customer_follow_ups"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "compensation_plans" ADD CONSTRAINT "FK_a4c1b2fff1d6a1fa22bc91d8ff7" FOREIGN KEY ("worker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_close_records" ADD CONSTRAINT "FK_38133f4f112870693b7229ce59f" FOREIGN KEY ("closed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "cash_close_records" DROP CONSTRAINT "FK_38133f4f112870693b7229ce59f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "compensation_plans" DROP CONSTRAINT "FK_a4c1b2fff1d6a1fa22bc91d8ff7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_call_logs" DROP CONSTRAINT "FK_8b9c74b34fe7807407261d376e4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_call_logs" DROP CONSTRAINT "FK_179341ede8cb237b7ae107eb006"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_call_logs" DROP CONSTRAINT "FK_92ef0298a33b749b833ce6366bb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_call_logs" DROP CONSTRAINT "FK_022033e35a631eaab40a4e12e11"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_follow_ups" DROP CONSTRAINT "FK_535164a775f97de569f3b98c560"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_follow_ups" DROP CONSTRAINT "FK_3ce3dc86277c7469431eb0d3745"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customer_follow_ups" DROP CONSTRAINT "FK_ddca0f78090e533262ff3abfa9d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "notifications" DROP CONSTRAINT "FK_5332a4daa46fd3f4e6625dd275d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_activity_logs" DROP CONSTRAINT "FK_7c7357d1b64b7191b277df97f02"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_activity_logs" DROP CONSTRAINT "FK_4d1de26125084ddfb67de121279"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_activity_logs" DROP CONSTRAINT "FK_ab8de6590a94e22d5583cbbb452"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_work_logs" DROP CONSTRAINT "FK_0ca8ed21c1313565a82d4ad1010"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_work_logs" DROP CONSTRAINT "FK_5e838bfd6170c22e5114f7fcbaf"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_work_logs" DROP CONSTRAINT "FK_1a80301f12abeb1fdb81b8cfc32"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payroll_adjustments" DROP CONSTRAINT "FK_baec2654297e077c3963f49810b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payroll_adjustments" DROP CONSTRAINT "FK_c297d2d83f51369a8a88c1e77d6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payroll_adjustments" DROP CONSTRAINT "FK_9b3c53eaa8f0f98f6bfdcd7bcdf"`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" DROP CONSTRAINT "FK_01b9b60912e2cc1ebfc6e5b6441"`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" DROP CONSTRAINT "FK_cb8a9ecdb628ea1befdbaf6e078"`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" DROP CONSTRAINT "FK_fd0e03ebb064cf048971b29d639"`,
    );
    await queryRunner.query(
      `ALTER TABLE "expenses" DROP CONSTRAINT "FK_846b0e68882344c4de16ebc80ba"`,
    );
    await queryRunner.query(
      `ALTER TABLE "employee_payments" DROP CONSTRAINT "FK_11d04732fe563a900431538e5cb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "employee_payments" DROP CONSTRAINT "FK_63c4d073ecd13ac66a10ee207d8"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_sequences" DROP CONSTRAINT "FK_572be3370d7283eac5f1e494a8e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payrolls" DROP CONSTRAINT "FK_a57377d3de7c0fb3aa46c8100d6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payrolls" DROP CONSTRAINT "FK_fcca9ece3fb39cbfdc13241802c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payroll_entries" DROP CONSTRAINT "FK_e5ecfcd366e2ddb5c0420a57734"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payroll_entries" DROP CONSTRAINT "FK_9af5a52c53cddc5d9cc0e4f936d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP CONSTRAINT "FK_7ae6334059289559722437bcc1c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "FK_ed2489b39a3540cdcd21505f195"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "FK_f124185d2e475ae755b178ef1b7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "FK_2cc05592859eba0cf60c44b80d3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "FK_9ef04f48e468eec6fff9beb322b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "FK_222cd7bf166a2d7a6aad9cdebee"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "FK_568f81ad6a0516344ef30f5ed86"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "FK_772d0ce0473ac2ccfa26060dbe9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" DROP CONSTRAINT "FK_48f20e5f3bafd282ca876aef968"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" DROP CONSTRAINT "FK_e8fe12cc25d0796abbccc1380cf"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" DROP CONSTRAINT "FK_f01c6758242865c661883a44d55"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" DROP CONSTRAINT "FK_b2f7b823a21562eeca20e72b006"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP CONSTRAINT "FK_2ef2953d0ecbc7801c03d8ebf77"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP CONSTRAINT "FK_8071013552251b92744519386f5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP CONSTRAINT "FK_50c0e024c082c162649a6fc9e93"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP CONSTRAINT "FK_4b7bcdfcab38cf99bc8ded5c48a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" DROP CONSTRAINT "FK_145532db85752b29c57d2b7b1f1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_packagers" DROP CONSTRAINT "FK_59dd1440252f93ad72e131f6ce3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_packagers" DROP CONSTRAINT "FK_aeb8b82f0bd636125955d55c170"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_washers" DROP CONSTRAINT "FK_7200e75485d8fa486e6ed9dfba6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_item_washers" DROP CONSTRAINT "FK_5f652764eadfc5e7d8123509f6e"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_57b49b65053b59777a82710f51"`,
    );
    await queryRunner.query(`DROP TABLE "cash_close_records"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_51da9a5045017580da9ca5f653"`,
    );
    await queryRunner.query(`DROP TABLE "company_notification_settings"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_de8b4d8e982e25c1cea82f7d52"`,
    );
    await queryRunner.query(`DROP TABLE "compensation_plans"`);
    await queryRunner.query(
      `DROP TYPE "public"."compensation_plans_pay_model_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."compensation_plans_wage_type_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_804958ce57edea6c0404629be4"`,
    );
    await queryRunner.query(`DROP TABLE "customer_call_logs"`);
    await queryRunner.query(
      `DROP TYPE "public"."customer_call_logs_type_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_bd8e9aa7d5f83e0b893e0af7df"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_b8fe0c80318093dc4b90051bba"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."uq_quality_follow_up_per_order"`,
    );
    await queryRunner.query(`DROP TABLE "customer_follow_ups"`);
    await queryRunner.query(
      `DROP TYPE "public"."customer_follow_ups_satisfaction_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."customer_follow_ups_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."customer_follow_ups_kind_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_ad1ab784d37e61a0be7bce5047"`,
    );
    await queryRunner.query(`DROP TABLE "notification_reminders"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_fa16560fe8bd4e57fbddce0031"`,
    );
    await queryRunner.query(`DROP TABLE "notifications"`);
    await queryRunner.query(`DROP TYPE "public"."notifications_category_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_6435acfec850729ea7e2e3a7ad"`,
    );
    await queryRunner.query(`DROP TABLE "order_activity_logs"`);
    await queryRunner.query(
      `DROP TYPE "public"."order_activity_logs_to_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."order_activity_logs_from_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."order_activity_logs_activity_type_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_1c526e23dd9cffeb56853b24f2"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_0c337d6a4e02c4be34d3da400d"`,
    );
    await queryRunner.query(`DROP TABLE "order_item_work_logs"`);
    await queryRunner.query(
      `DROP TYPE "public"."order_item_work_logs_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."order_item_work_logs_role_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_bcddd40705ae9fd7987fcaeb74"`,
    );
    await queryRunner.query(`DROP TABLE "payroll_adjustments"`);
    await queryRunner.query(
      `DROP TYPE "public"."payroll_adjustments_type_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_23d893fb1192c6f386315b0fb9"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_a4808324310128bcdcef89f235"`,
    );
    await queryRunner.query(`DROP TABLE "expenses"`);
    await queryRunner.query(`DROP TYPE "public"."expenses_paid_by_enum"`);
    await queryRunner.query(`DROP TYPE "public"."expenses_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."expenses_category_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_5de2803816391bcfd7d4fc5a91"`,
    );
    await queryRunner.query(`DROP TABLE "employee_payments"`);
    await queryRunner.query(`DROP TYPE "public"."employee_payments_type_enum"`);
    await queryRunner.query(`DROP TABLE "order_sequences"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_7475b21788d848bcfa93c11280"`,
    );
    await queryRunner.query(`DROP TABLE "payroll_settings"`);
    await queryRunner.query(
      `DROP TYPE "public"."payroll_settings_rewash_penalty_mode_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."payroll_settings_pay_model_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_29456b074b0a36905a30c41614"`,
    );
    await queryRunner.query(`DROP TABLE "payrolls"`);
    await queryRunner.query(`DROP TYPE "public"."payrolls_status_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_bff66498258495615a99cc900a"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_51968aecc160fe796f3b1a43cc"`,
    );
    await queryRunner.query(`DROP TABLE "payroll_entries"`);
    await queryRunner.query(`DROP TYPE "public"."payroll_entries_role_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_a000cca60bcf04454e72769949"`,
    );
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP TYPE "public"."users_role_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_d95ebf731e4f442488d77d20f2"`,
    );
    await queryRunner.query(`DROP TABLE "orders"`);
    await queryRunner.query(`DROP TYPE "public"."orders_discount_type_enum"`);
    await queryRunner.query(`DROP TYPE "public"."orders_intake_reason_enum"`);
    await queryRunner.query(`DROP TYPE "public"."orders_priority_enum"`);
    await queryRunner.query(`DROP TYPE "public"."orders_status_enum"`);
    await queryRunner.query(`DROP TABLE "payments"`);
    await queryRunner.query(`DROP TYPE "public"."payments_type_enum"`);
    await queryRunner.query(`DROP TYPE "public"."payments_status_enum"`);
    await queryRunner.query(
      `DROP TYPE "public"."payments_payment_method_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_358ce7c395b3969198e4f7eb75"`,
    );
    await queryRunner.query(`DROP TABLE "order_items"`);
    await queryRunner.query(
      `DROP TYPE "public"."order_items_item_status_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_f9588b64b6901b92c078454976"`,
    );
    await queryRunner.query(`DROP TABLE "order_item_packagers"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_029d46b3ece916791a55b4f445"`,
    );
    await queryRunner.query(`DROP TABLE "order_item_washers"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_c573a49640defc85cb732757f9"`,
    );
    await queryRunner.query(`DROP TABLE "services"`);
    await queryRunner.query(`DROP TYPE "public"."services_unit_type_enum"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_c7394e23cee3906898dc219c5c"`,
    );
    await queryRunner.query(`DROP TABLE "customers"`);
    await queryRunner.query(`DROP TYPE "public"."customers_source_enum"`);
    await queryRunner.query(`DROP TYPE "public"."customers_segment_enum"`);
    await queryRunner.query(`DROP TABLE "companies"`);
    await queryRunner.query(
      `DROP TYPE "public"."companies_subscription_status_enum"`,
    );
  }
}
