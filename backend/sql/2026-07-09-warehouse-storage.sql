-- Ombor (Sklad) — buyurtmani vaqtincha saqlash.
-- Mijoz buyurtmani hozir olmoqchi bo'lmasa (masalan ta'mir tufayli),
-- qadoqlangan buyum javondan skladga o'tkaziladi va keyinroq yetkaziladi.
-- PostgreSQL uchun qo'lda ishga tushiring (DB_SYNCHRONIZE=false bo'lsa).

-- 1) Yangi hayot sikli holatlari: pending_storage, in_storage.
--    Bular chiziqli oqimda emas — "hold" holatlar (qadoqlangandan keyin yon shox).
ALTER TYPE orders_status_enum ADD VALUE IF NOT EXISTS 'pending_storage';
ALTER TYPE orders_status_enum ADD VALUE IF NOT EXISTS 'in_storage';
ALTER TYPE order_items_item_status_enum ADD VALUE IF NOT EXISTS 'pending_storage';
ALTER TYPE order_items_item_status_enum ADD VALUE IF NOT EXISTS 'in_storage';

-- 2) Yangi activity type'lar (tarix uchun).
DO $$ BEGIN
  ALTER TYPE order_activity_type ADD VALUE IF NOT EXISTS 'storage_requested';
  ALTER TYPE order_activity_type ADD VALUE IF NOT EXISTS 'returned_from_delivery';
  ALTER TYPE order_activity_type ADD VALUE IF NOT EXISTS 'storage_confirmed';
  ALTER TYPE order_activity_type ADD VALUE IF NOT EXISTS 'storage_updated';
  ALTER TYPE order_activity_type ADD VALUE IF NOT EXISTS 'retrieved_from_storage';
EXCEPTION
  WHEN undefined_object THEN NULL;
END $$;

-- 3) Ombor maydonlari (buyurtma darajasida — butun buyurtma birga saqlanadi).
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS warehouse_location VARCHAR(50) NULL,
  ADD COLUMN IF NOT EXISTS stored_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS storage_reason TEXT NULL,
  ADD COLUMN IF NOT EXISTS expected_retrieval_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS stored_by_id UUID NULL;

DO $$ BEGIN
  ALTER TABLE orders
    ADD CONSTRAINT fk_orders_stored_by
    FOREIGN KEY (stored_by_id) REFERENCES users(id) ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
