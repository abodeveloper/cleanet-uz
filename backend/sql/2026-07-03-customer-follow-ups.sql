-- Qo'ng'iroq qaydlari va qayta qo'ng'iroqlar jadvali
CREATE TYPE customer_follow_up_status AS ENUM (
  'pending',
  'completed',
  'cancelled',
  'converted'
);

CREATE TABLE IF NOT EXISTS customer_follow_ups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  operator_id UUID NOT NULL REFERENCES users(id) ON DELETE SET NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  notes TEXT,
  status customer_follow_up_status NOT NULL DEFAULT 'pending',
  outcome_note TEXT,
  completed_at TIMESTAMPTZ,
  order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_follow_ups_company_status_scheduled
  ON customer_follow_ups (company_id, status, scheduled_at);

CREATE INDEX IF NOT EXISTS idx_customer_follow_ups_company_customer
  ON customer_follow_ups (company_id, customer_id);
