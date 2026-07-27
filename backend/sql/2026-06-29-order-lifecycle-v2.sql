-- Buyurtma hayot sikli yangilanishi: washed, out_for_delivery va delivery_driver_id
-- PostgreSQL uchun qo'lda ishga tushiring (DB_SYNCHRONIZE=false bo'lsa)

ALTER TYPE orders_status_enum ADD VALUE IF NOT EXISTS 'washed';
ALTER TYPE orders_status_enum ADD VALUE IF NOT EXISTS 'out_for_delivery';
ALTER TYPE order_items_item_status_enum ADD VALUE IF NOT EXISTS 'washed';
ALTER TYPE order_items_item_status_enum ADD VALUE IF NOT EXISTS 'out_for_delivery';

ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_driver_id uuid NULL;
ALTER TABLE orders
  ADD CONSTRAINT fk_orders_delivery_driver
  FOREIGN KEY (delivery_driver_id) REFERENCES users(id) ON DELETE SET NULL;
