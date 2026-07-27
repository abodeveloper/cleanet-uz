-- Barcha operator qo'ng'iroqlari tarixi
CREATE TYPE customer_call_log_type AS ENUM (
  'order_created',
  'follow_up_scheduled',
  'declined',
  'follow_up_completed',
  'follow_up_cancelled',
  'follow_up_rescheduled'
);

CREATE TABLE IF NOT EXISTS customer_call_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  operator_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  type customer_call_log_type NOT NULL,
  phone_number VARCHAR(20) NOT NULL,
  notes TEXT,
  order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
  follow_up_id UUID REFERENCES customer_follow_ups(id) ON DELETE SET NULL,
  scheduled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_call_logs_company_customer_created
  ON customer_call_logs (company_id, customer_id, created_at DESC);
