-- Ish haqi (Payroll) — ishchilarga bajarilgan ish uchun haq.
-- Manba: order_item_work_logs (COUNTED yozuvlar). Yopilganda snapshot qilinadi.
-- PostgreSQL uchun qo'lda ishga tushiring (DB_SYNCHRONIZE=false bo'lsa).

-- 1) Enum turlari.
DO $$ BEGIN
  CREATE TYPE payroll_settings_pay_model_enum AS ENUM ('per_unit', 'percent');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payrolls_status_enum AS ENUM ('draft', 'finalized');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- payroll_entries.role — order_item_work_logs bilan bir xil enum (washer|packager).
-- Mavjud order_item_work_logs_role_enum ni qayta ishlatamiz.

-- 2) Sozlamalar (kompaniyaga bitta).
CREATE TABLE IF NOT EXISTS payroll_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  pay_model payroll_settings_pay_model_enum NOT NULL DEFAULT 'per_unit',
  washer_per_sqm    numeric(12,2) NOT NULL DEFAULT 0,
  washer_per_piece  numeric(12,2) NOT NULL DEFAULT 0,
  packager_per_sqm  numeric(12,2) NOT NULL DEFAULT 0,
  packager_per_piece numeric(12,2) NOT NULL DEFAULT 0,
  washer_percent    numeric(6,3)  NOT NULL DEFAULT 0,
  packager_percent  numeric(6,3)  NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_payroll_settings_company ON payroll_settings(company_id);

-- 3) Payroll yopishlari.
CREATE TABLE IF NOT EXISTS payrolls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  period_from timestamptz NOT NULL,
  period_to   timestamptz NOT NULL,
  status payrolls_status_enum NOT NULL DEFAULT 'finalized',
  total_amount numeric(14,2) NOT NULL DEFAULT 0,
  work_log_count int NOT NULL DEFAULT 0,
  created_by_id uuid NULL REFERENCES users(id) ON DELETE SET NULL,
  expense_id uuid NULL
);
CREATE INDEX IF NOT EXISTS ix_payrolls_company_created ON payrolls(company_id, created_at);

-- 4) Payroll qatorlari (ishchi snapshot).
CREATE TABLE IF NOT EXISTS payroll_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  payroll_id uuid NOT NULL REFERENCES payrolls(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role order_item_work_logs_role_enum NOT NULL,
  work_count numeric(12,4) NOT NULL DEFAULT 0,
  total_measure numeric(14,4) NOT NULL DEFAULT 0,
  earned_amount numeric(14,2) NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_payroll_entries_payroll ON payroll_entries(company_id, payroll_id);
CREATE INDEX IF NOT EXISTS ix_payroll_entries_worker ON payroll_entries(company_id, worker_id);

-- 5) Ish yozuviga to'lov belgisi.
ALTER TABLE order_item_work_logs
  ADD COLUMN IF NOT EXISTS paid_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS payroll_id uuid NULL;
