-- To'lovni tizimga kim kiritgani (qayd etgani) — moliya "Kirim" ro'yxati uchun.
ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS recorded_by_id uuid NULL
  REFERENCES users(id) ON DELETE SET NULL;

-- Mavjud to'lovlar uchun: mavjud bo'lsa collected_by, aks holda confirmed_by ni
-- taxminiy "kiritgan" sifatida to'ldiramiz (backfill).
UPDATE payments
  SET recorded_by_id = COALESCE(collected_by_id, confirmed_by_id)
  WHERE recorded_by_id IS NULL;
