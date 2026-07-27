-- Kunlik kassa yopilishi yozuvlari (sanab topilgan naqd + yopish snapshot).
-- PostgreSQL uchun qo'lda ishga tushiring (DB_SYNCHRONIZE=false bo'lsa).

CREATE TABLE IF NOT EXISTS cash_close_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  business_date date NOT NULL,
  counted_cash numeric(14,2) NOT NULL,
  expected_cash numeric(14,2) NULL,
  cash_in numeric(14,2) NULL,
  expenses_total numeric(14,2) NULL,
  salary_paid numeric(14,2) NULL,
  difference numeric(14,2) NULL,
  note text NULL,
  closed_at timestamptz NULL,
  closed_by_id uuid NULL REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT uq_cash_close_company_date UNIQUE (company_id, business_date)
);

CREATE INDEX IF NOT EXISTS ix_cash_close_company_date
  ON cash_close_records(company_id, business_date);
