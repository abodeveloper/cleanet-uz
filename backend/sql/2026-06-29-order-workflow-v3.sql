-- Workflow v3: prioritet, yetkazish rejasi
DO $$ BEGIN
  CREATE TYPE order_priority AS ENUM ('normal', 'express');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS priority order_priority NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS delivery_scheduled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivery_notes TEXT;

DO $$ BEGIN
  ALTER TYPE order_activity_type ADD VALUE IF NOT EXISTS 'order_claimed';
  ALTER TYPE order_activity_type ADD VALUE IF NOT EXISTS 'en_route_confirmed';
  ALTER TYPE order_activity_type ADD VALUE IF NOT EXISTS 'pickup_items_recorded';
  ALTER TYPE order_activity_type ADD VALUE IF NOT EXISTS 'delivery_started';
  ALTER TYPE order_activity_type ADD VALUE IF NOT EXISTS 'delivery_completed';
EXCEPTION
  WHEN undefined_object THEN NULL;
END $$;
