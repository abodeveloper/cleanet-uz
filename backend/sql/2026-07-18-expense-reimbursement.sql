-- Chiqim: kim to'lagan (kassa vs xodim) + qaytarish holati.
-- Xodim cho'ntaktan to'lagan tasdiqlangan chiqim → qaytarilmaguncha xodim balansiga qo'shiladi.

DO $$ BEGIN
  CREATE TYPE expenses_paid_by_enum AS ENUM ('company_cash', 'employee');
EXCEPTION WHEN duplicate_object THEN null; END $$;

ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS paid_by expenses_paid_by_enum NOT NULL DEFAULT 'company_cash';

ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS payer_id uuid NULL REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS reimbursed_at timestamptz NULL;

ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS reimbursed_amount numeric(12, 2) NOT NULL DEFAULT 0;

ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS reimbursement_payment_id uuid NULL
    REFERENCES employee_payments(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_expenses_company_payer_status
  ON expenses (company_id, payer_id, status);

-- employee_payments.type: reimbursement qo'shish
DO $$ BEGIN
  ALTER TYPE employee_payments_type_enum ADD VALUE IF NOT EXISTS 'reimbursement';
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN undefined_object THEN null;
END $$;
