-- Qayta yuvishga kim qaytargani (qadoqlovchi yoki haydovchi) — yuvuvchi
-- navbatidagi banner to'g'ri ism va rolni ko'rsatishi uchun.
ALTER TABLE order_items
  ADD COLUMN IF NOT EXISTS rewash_requested_by_id uuid NULL
    REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rewash_requested_by_role varchar(30) NULL;
