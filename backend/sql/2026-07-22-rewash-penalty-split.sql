-- Qayta yuvish jarimasi: yuvuvchi/qadoqlovchi split foizlari (sozlanadigan).

ALTER TABLE payroll_settings
  ADD COLUMN IF NOT EXISTS rewash_split_internal_washer_percent numeric(6,3) NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS rewash_split_client_washer_percent numeric(6,3) NOT NULL DEFAULT 60;
