-- Istalgan paytda bonus/jarima yozuvi.

DO $$ BEGIN
  CREATE TYPE payroll_adjustments_type_enum AS ENUM ('bonus', 'penalty');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS payroll_adjustments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id      uuid NOT NULL,
  worker_id       uuid NOT NULL,
  type            payroll_adjustments_type_enum NOT NULL,
  amount          numeric(14,2) NOT NULL,
  note            text NULL,
  recorded_at     timestamptz NOT NULL DEFAULT now(),
  recorded_by_id  uuid NULL,
  expense_id      uuid NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payroll_adjustments_company_worker
  ON payroll_adjustments (company_id, worker_id);
