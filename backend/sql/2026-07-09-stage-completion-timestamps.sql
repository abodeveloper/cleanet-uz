-- Bosqich tugash vaqtlari — vazifa ro'yxatlarini aniq saralash uchun.
-- Haydovchi/yuvuvchi/qadoqlovchi "Bajarilgan" ro'yxatlari oxirgi bajarilgan
-- ish birinchi bo'lib chiqishi uchun aynan shu vaqtlarga tayanadi.

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS picked_up_at timestamptz NULL;
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz NULL;

ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS washed_at timestamptz NULL;
ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS packaged_at timestamptz NULL;

-- Backfill (eski ma'lumot uchun taxminiy): mavjud updated_at ni ishlatamiz.
-- Yangi ma'lumotlar aniq vaqt bilan yoziladi.

-- Olib kelingan: PENDING/IN_TRANSIT dan o'tgan barcha buyurtmalar.
UPDATE orders
  SET picked_up_at = updated_at
  WHERE picked_up_at IS NULL
    AND status NOT IN ('pending', 'in_transit');

-- Yetkazilgan: yakunlangan buyurtmalar.
UPDATE orders
  SET delivered_at = updated_at
  WHERE delivered_at IS NULL
    AND status = 'completed';

-- Yuvilgan: yuvishdan keyingi bosqichlardagi buyumlar.
UPDATE order_items
  SET washed_at = updated_at
  WHERE washed_at IS NULL
    AND item_status IN (
      'washed', 'packaging', 'packaged',
      'ready_for_delivery', 'out_for_delivery', 'completed'
    );

-- Qadoqlangan: qadoqlashdan keyingi bosqichlardagi buyumlar.
UPDATE order_items
  SET packaged_at = updated_at
  WHERE packaged_at IS NULL
    AND item_status IN (
      'packaged', 'ready_for_delivery', 'out_for_delivery', 'completed'
    );
