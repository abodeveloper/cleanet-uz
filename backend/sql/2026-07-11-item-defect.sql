-- Olib kelishda haydovchi qayd etadigan NUQSON — ko'p rasm + izoh.
-- Yuvish/qadoqlash isbotidan (evidence_url) alohida: nuqson butun jarayonda
-- saqlanadi va yuvuvchi/qadoqlovchi ham ko'radi.
ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS defect_photos jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS defect_note text NULL;
