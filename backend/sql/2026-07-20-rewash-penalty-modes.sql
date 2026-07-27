-- Qayta yuvish jarimasi: kompaniya bo'yicha mode (xodimga individual emas).

DO $$ BEGIN
  CREATE TYPE payroll_settings_rewash_penalty_mode_enum AS ENUM (
    'per_return',
    'free_quota',
    'rate_threshold',
    'flat_if_any'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE payroll_settings
  ADD COLUMN IF NOT EXISTS rewash_penalty_mode payroll_settings_rewash_penalty_mode_enum
    NOT NULL DEFAULT 'per_return',
  ADD COLUMN IF NOT EXISTS rewash_free_quota integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rewash_rate_threshold_percent numeric(6,3) NOT NULL DEFAULT 0;
