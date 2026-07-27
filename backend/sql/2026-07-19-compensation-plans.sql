-- Kompensatsiya rejalari: xodimga individual stavka, min summa, jarima, bonus.
-- PostgreSQL uchun qo'lda ishga tushiring (DB_SYNCHRONIZE=false bo'lsa).

-- 1) Kompaniya defaultlari (shablon).
ALTER TABLE payroll_settings
  ADD COLUMN IF NOT EXISTS operator_min_order_amount numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rewash_penalty_fixed      numeric(12,2) NOT NULL DEFAULT 0;

-- 2) Payroll entry: bonus / jarima breakdown.
ALTER TABLE payroll_entries
  ADD COLUMN IF NOT EXISTS bonus_amount   numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS penalty_amount numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rewash_count   numeric(12,4) NOT NULL DEFAULT 0;

-- 3) Qayta yuvish jarimasi ikki marta kesilmasligi uchun.
ALTER TABLE order_item_work_logs
  ADD COLUMN IF NOT EXISTS penalty_payroll_id uuid NULL;

CREATE INDEX IF NOT EXISTS idx_work_logs_penalty_payroll
  ON order_item_work_logs (company_id, penalty_payroll_id)
  WHERE penalty_payroll_id IS NOT NULL;

-- 4) Xodim kompensatsiya rejalari.
DO $$ BEGIN
  CREATE TYPE compensation_plans_wage_type_enum AS ENUM ('monthly', 'daily');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE compensation_plans_pay_model_enum AS ENUM ('per_unit', 'percent');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS compensation_plans (
  id                            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id                    uuid NOT NULL,
  worker_id                     uuid NOT NULL,
  wage_type                     compensation_plans_wage_type_enum NOT NULL DEFAULT 'monthly',
  base_monthly                  numeric(12,2) NOT NULL DEFAULT 0,
  daily_rate                    numeric(12,2) NOT NULL DEFAULT 0,
  inherit_rates                 boolean NOT NULL DEFAULT true,
  pay_model                     compensation_plans_pay_model_enum NULL,
  per_sqm                       numeric(12,2) NOT NULL DEFAULT 0,
  per_piece                     numeric(12,2) NOT NULL DEFAULT 0,
  per_kg                        numeric(12,2) NOT NULL DEFAULT 0,
  percent                       numeric(6,3) NOT NULL DEFAULT 0,
  driver_pickup_percent         numeric(6,3) NOT NULL DEFAULT 0,
  driver_delivery_percent       numeric(6,3) NOT NULL DEFAULT 0,
  operator_commission_percent   numeric(6,3) NOT NULL DEFAULT 0,
  operator_per_order            numeric(12,2) NOT NULL DEFAULT 0,
  operator_min_order_amount     numeric(14,2) NOT NULL DEFAULT 0,
  rewash_penalty_fixed          numeric(12,2) NOT NULL DEFAULT 0,
  pending_bonus                 numeric(12,2) NOT NULL DEFAULT 0,
  created_at                    timestamptz NOT NULL DEFAULT now(),
  updated_at                    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_compensation_plans_company_worker UNIQUE (company_id, worker_id)
);

CREATE INDEX IF NOT EXISTS idx_compensation_plans_company
  ON compensation_plans (company_id);

-- Mavjud xodimlar uchun reja (oklad + kompaniya defaultlari).
INSERT INTO compensation_plans (
  company_id, worker_id, wage_type, base_monthly, inherit_rates,
  operator_min_order_amount, rewash_penalty_fixed
)
SELECT
  u.company_id,
  u.id,
  'monthly',
  COALESCE(u.monthly_salary, 0),
  true,
  COALESCE(s.operator_min_order_amount, 0),
  COALESCE(s.rewash_penalty_fixed, 0)
FROM users u
LEFT JOIN payroll_settings s ON s.company_id = u.company_id
ON CONFLICT (company_id, worker_id) DO NOTHING;
