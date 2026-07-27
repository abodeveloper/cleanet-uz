-- Qayta yuvish sababi (yuvish sifatiga nisbatan shikoyat) — olib kelishdagi
-- mavjud NUQSON (defect_note/defect_photos) dan ALOHIDA saqlanadi, chalkashmasligi uchun.
ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS rewash_reason text NULL,
  ADD COLUMN IF NOT EXISTS rewash_photos jsonb NOT NULL DEFAULT '[]'::jsonb;
