-- Buyurtma faollik jurnali (audit trail)
-- DB_SYNCHRONIZE=true bo'lsa TypeORM avtomatik yaratadi; aks holda qo'lda ishga tushiring.

DO $$ BEGIN
  CREATE TYPE order_activity_type AS ENUM (
    'order_created',
    'pickup_driver_assigned',
    'delivery_driver_assigned',
    'item_status_changed',
    'payment_received',
    'order_closed',
    'order_split'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS order_activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  order_item_id UUID REFERENCES order_items(id) ON DELETE SET NULL,
  short_id VARCHAR(50),
  activity_type order_activity_type NOT NULL,
  from_status order_lifecycle_status,
  to_status order_lifecycle_status,
  performed_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  performed_by_role VARCHAR(50),
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_activity_logs_order
  ON order_activity_logs (company_id, order_id, created_at DESC);
