-- Xodim hisobi (buxgalteriya): xodimga berilgan avans/to'lovlar jurnali.
-- SALARY xarajati faqat payroll yopilganda (accrual); bu yozuvlar qoldiqni kamaytiradi.
-- Qoldiq = jami hisoblangan (payroll_entries) − jami berilgan (bu jadval).
-- PostgreSQL uchun qo'lda ishga tushiring (DB_SYNCHRONIZE=false bo'lsa).

DO $$ BEGIN
  CREATE TYPE employee_payments_type_enum AS ENUM ('advance', 'settlement');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS employee_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  worker_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL,
  type employee_payments_type_enum NOT NULL,
  paid_at timestamptz NOT NULL,
  note text NULL,
  payroll_id uuid NULL,
  recorded_by_id uuid NULL REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS ix_employee_payments_worker
  ON employee_payments(company_id, worker_id);
