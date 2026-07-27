-- To'lovni "kechib yuborish" (write-off) tizimi:
-- korxona sozlamalari, buyurtma bo'yicha kechilgan summa va audit tipi.

-- Korxona sozlamalari: maksimal kechish summasi va izohsiz kechish chegarasi.
ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS waiver_max_amount decimal(12,2) NOT NULL DEFAULT 5000;
ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS waiver_comment_threshold decimal(12,2) NOT NULL DEFAULT 5000;

-- Buyurtma bo'yicha jami kechilgan summa va oxirgi izoh.
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS waived_amount decimal(12,2) NOT NULL DEFAULT 0;
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS waive_reason text NULL;

-- Audit tipi: buyurtma tarixida kechish yozuvlari uchun.
ALTER TYPE order_activity_type ADD VALUE IF NOT EXISTS 'amount_waived';
