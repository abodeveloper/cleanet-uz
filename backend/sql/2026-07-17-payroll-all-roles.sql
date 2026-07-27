-- Payroll: barcha rollar uchun (baza oylik + rolga qarab o'zgaruvchi).
-- Baza oylik har xodimda (users.monthly_salary), operator komissiya/bonus,
-- payroll_entries endi baza + o'zgaruvchi breakdown bilan (role → varchar).
-- PostgreSQL uchun qo'lda ishga tushiring (DB_SYNCHRONIZE=false bo'lsa).

-- 1) Har xodimga belgilangan oylik (oklad).
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS monthly_salary numeric(12,2) NOT NULL DEFAULT 0;

-- 2) Operator: komissiya % va/yoki har buyurtma bonusi.
ALTER TABLE payroll_settings
  ADD COLUMN IF NOT EXISTS operator_commission_percent numeric(6,3) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS operator_per_order          numeric(12,2) NOT NULL DEFAULT 0;

-- 3) Operator to'lov belgisi buyurtmada.
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS operator_payroll_id uuid NULL;

-- 4) payroll_entries.role enum'iga barcha rollarni qo'shamiz (ma'lumot buzilmaydi).
ALTER TYPE payroll_entries_role_enum ADD VALUE IF NOT EXISTS 'operator';
ALTER TYPE payroll_entries_role_enum ADD VALUE IF NOT EXISTS 'cashier';
ALTER TYPE payroll_entries_role_enum ADD VALUE IF NOT EXISTS 'company_admin';

ALTER TABLE payroll_entries
  ADD COLUMN IF NOT EXISTS base_amount     numeric(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS variable_amount numeric(14,2) NOT NULL DEFAULT 0;
