-- Buyurtmani bekor qilish (operator/admin) — terminal holat, bazadan o'chmaydi.
-- PostgreSQL uchun qo'lda ishga tushiring (DB_SYNCHRONIZE=false bo'lsa).

-- 1) Yangi hayot sikli holati: cancelled.
ALTER TYPE orders_status_enum ADD VALUE IF NOT EXISTS 'cancelled';
ALTER TYPE order_items_item_status_enum ADD VALUE IF NOT EXISTS 'cancelled';

-- 2) Yangi activity type.
DO $$ BEGIN
  ALTER TYPE order_activity_type ADD VALUE IF NOT EXISTS 'order_cancelled';
EXCEPTION
  WHEN undefined_object THEN NULL;
END $$;

-- 3) Bekor qilish maydonlari.
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS cancel_reason text NULL,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS cancelled_by_id uuid NULL
    REFERENCES users(id) ON DELETE SET NULL;
