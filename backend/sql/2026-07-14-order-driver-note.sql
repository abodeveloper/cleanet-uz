-- Olib kelish haydovchisi uchun izoh — faqat haydovchi va buyurtma tafsilotida
-- ko'rinadi (yuvuvchi/qadoqlovchida emas).
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS driver_note text NULL;
