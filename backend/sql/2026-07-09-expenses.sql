-- Chiqim (xarajat) moduli: hamma qo'sha oladi, admindan boshqasi tasdiqlanadi.
-- Faqat 'approved' chiqimlar moliyaga hisobga olinadi.

DO $$ BEGIN
  CREATE TYPE expenses_category_enum AS ENUM (
    'water', 'electricity', 'gas', 'rent', 'salary', 'chemicals',
    'fuel', 'transport', 'equipment', 'tax', 'other'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE expenses_status_enum AS ENUM ('pending', 'approved', 'rejected');
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  amount decimal(12,2) NOT NULL,
  category expenses_category_enum NOT NULL,
  note text NULL,
  receipt_url text NULL,
  spent_at timestamptz NOT NULL DEFAULT now(),
  status expenses_status_enum NOT NULL DEFAULT 'pending',
  created_by_id uuid NULL REFERENCES users(id) ON DELETE SET NULL,
  created_by_role varchar(50) NULL,
  reviewed_by_id uuid NULL REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz NULL,
  reject_reason text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_expenses_company_status_created
  ON expenses (company_id, status, created_at);
