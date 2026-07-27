-- Sexga qabul qilish gate'i — haydovchi olib kelgan/qaytargan buyumlar
-- admin yoki qadoqlovchi tomonidan jismonan qabul qilinishi ("Qabul qildim")
-- kutiladi. PostgreSQL uchun qo'lda ishga tushiring (DB_SYNCHRONIZE=false bo'lsa).

-- 1) Yangi hayot sikli holati: pending_intake (hold — chiziqli oqimda emas).
ALTER TYPE orders_status_enum ADD VALUE IF NOT EXISTS 'pending_intake';
ALTER TYPE order_items_item_status_enum ADD VALUE IF NOT EXISTS 'pending_intake';

-- 2) Yangi activity type'lar (tarix uchun).
DO $$ BEGIN
  ALTER TYPE order_activity_type ADD VALUE IF NOT EXISTS 'intake_pending';
  ALTER TYPE order_activity_type ADD VALUE IF NOT EXISTS 'intake_confirmed';
EXCEPTION
  WHEN undefined_object THEN NULL;
END $$;

-- 3) Qabul sababi enum turi + ustuni (buyurtma darajasida).
DO $$ BEGIN
  CREATE TYPE orders_intake_reason_enum AS ENUM ('pickup', 'rework', 'not_accepted');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS intake_reason orders_intake_reason_enum NULL;
