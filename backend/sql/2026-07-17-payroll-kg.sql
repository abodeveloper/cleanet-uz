-- Payroll: kg birligi uchun alohida stavka (avval kg jimgina m² stavkasini ishlatardi).
-- per_unit modeli endi 3 birlik: m² / dona / kg — har biriga o'z stavkasi.
-- PostgreSQL uchun qo'lda ishga tushiring (DB_SYNCHRONIZE=false bo'lsa).

ALTER TABLE payroll_settings
  ADD COLUMN IF NOT EXISTS washer_per_kg   numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS packager_per_kg numeric(12,2) NOT NULL DEFAULT 0;
