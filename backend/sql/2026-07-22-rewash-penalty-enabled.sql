-- Avtomatik qayta yuvish jarimasini yoqish/o'chirish.

ALTER TABLE payroll_settings
  ADD COLUMN IF NOT EXISTS rewash_penalty_enabled boolean NOT NULL DEFAULT false;

-- Avval summa belgilangan kompaniyalarda jarima ochiq qolsin.
UPDATE payroll_settings
SET rewash_penalty_enabled = true
WHERE COALESCE(rewash_penalty_fixed, 0) > 0;
