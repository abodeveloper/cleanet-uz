-- P0: hisobotlar uchun ishonchli yakunlanish vaqti va payroll revers auditi.
-- PostgreSQL uchun qo'lda ishga tushiring (DB_SYNCHRONIZE=false bo'lsa).

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS completed_at timestamptz NULL;

-- Eski yakunlangan buyurtmalar uchun eng yaxshi mavjud tarix — updated_at.
UPDATE orders
SET completed_at = updated_at
WHERE status = 'completed'
  AND completed_at IS NULL;

CREATE INDEX IF NOT EXISTS ix_orders_company_completed_at
  ON orders(company_id, completed_at)
  WHERE completed_at IS NOT NULL;

ALTER TYPE payrolls_status_enum ADD VALUE IF NOT EXISTS 'voided';

ALTER TABLE payrolls
  ADD COLUMN IF NOT EXISTS voided_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS voided_by_id uuid NULL,
  ADD COLUMN IF NOT EXISTS void_reason text NULL;

DO $$ BEGIN
  ALTER TABLE payrolls
    ADD CONSTRAINT fk_payrolls_voided_by
    FOREIGN KEY (voided_by_id) REFERENCES users(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS ix_payrolls_company_status_period
  ON payrolls(company_id, status, period_from, period_to);
