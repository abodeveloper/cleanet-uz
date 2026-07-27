-- Bildirishnomalar (notifications) moduli.
-- Har bir foydalanuvchiga tegishli in-app bildirishnoma. Real vaqtda SSE orqali uzatiladi.
-- Manba: order_activity_logs oqimidagi hodisalar (event-driven).

DO $$ BEGIN
  CREATE TYPE notifications_category_enum AS ENUM (
    'order', 'task', 'payment', 'warehouse', 'system'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  recipient_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category notifications_category_enum NOT NULL DEFAULT 'system',
  type varchar(60) NOT NULL,
  title varchar(200) NOT NULL,
  body text NULL,
  data jsonb NULL,
  actor_id uuid NULL,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- O'qilmaganlar sonini va oxirgi xabarlar ro'yxatini tez olish uchun.
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
  ON notifications (company_id, recipient_id, is_read, created_at DESC);
