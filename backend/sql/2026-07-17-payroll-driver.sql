-- Payroll: haydovchi (driver) haqi — buyurtma summasidan foiz (pickup / delivery).
-- Ish birligi buyum emas, safar; manba: orders (picked_up_at / delivered_at).
-- PostgreSQL uchun qo'lda ishga tushiring (DB_SYNCHRONIZE=false bo'lsa).

-- 1) payroll_entries.role uchun alohida enum (washer|packager|driver).
DO $$ BEGIN
  CREATE TYPE payroll_entries_role_enum AS ENUM ('washer', 'packager', 'driver');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Ustunni yangi enum'ga o'tkazamiz (avval order_item_work_logs_role_enum edi).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'payroll_entries'
      AND column_name = 'role'
      AND udt_name <> 'payroll_entries_role_enum'
  ) THEN
    ALTER TABLE payroll_entries
      ALTER COLUMN role TYPE payroll_entries_role_enum
      USING role::text::payroll_entries_role_enum;
  END IF;
END $$;

-- 2) Sozlamalarga haydovchi foizlari.
ALTER TABLE payroll_settings
  ADD COLUMN IF NOT EXISTS driver_pickup_percent   numeric(6,3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS driver_delivery_percent numeric(6,3) NOT NULL DEFAULT 0;

-- 3) Buyurtmaga haydovchi to'lov belgilari (ikki marta to'lanmaydi).
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS pickup_payroll_id   uuid NULL,
  ADD COLUMN IF NOT EXISTS delivery_payroll_id uuid NULL;
