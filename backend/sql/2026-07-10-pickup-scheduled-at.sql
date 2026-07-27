-- Buyurtmaga ixtiyoriy "olib ketish vaqti" (pickup_scheduled_at).
-- Vaqt yaqinlashganda haydovchiga eslatma yuboriladi (scheduler).

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS pickup_scheduled_at timestamptz NULL;
